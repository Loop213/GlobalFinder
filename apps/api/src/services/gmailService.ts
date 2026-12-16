import { google } from 'googleapis';
import { env } from '../config/env';
import {
  decryptSecret,
  encryptSecret,
  signUnsubscribeToken,
} from '../config/crypto';
import {
  Attachment,
  Buyer,
  Campaign,
  CampaignRecipient,
  EmailHistory,
  Organization,
  SuppressionList,
} from '../models';
import { Errors } from '../utils/errors';
import { readAttachmentBuffer } from './storageService';
import { logActivity } from './auditService';

export const GMAIL_MINIMUM_SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
];

export function createOAuthClient(redirectUri = env.GMAIL_OAUTH_REDIRECT_URI) {
  return new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    redirectUri
  );
}

export function getGmailAuthUrl(stateToken: string): string {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw Errors.badRequest(
      'Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured on the server.'
    );
  }
  const oauth2Client = createOAuthClient();
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: GMAIL_MINIMUM_SCOPES,
    state: stateToken,
  });
}

export async function handleGmailOAuthCallback(params: {
  organizationId: string;
  userId: string;
  code: string;
}): Promise<{ email: string }> {
  const oauth2Client = createOAuthClient();
  const { tokens } = await oauth2Client.getToken(params.code);
  if (!tokens.access_token) {
    throw Errors.badRequest('Google OAuth did not return an access token');
  }
  oauth2Client.setCredentials(tokens);

  const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
  const profile = await oauth2.userinfo.get();
  const email = profile.data.email;
  if (!email) {
    throw Errors.badRequest('Could not resolve Gmail email address');
  }

  const updateData: Record<string, unknown> = {
    'gmailIntegration.connected': true,
    'gmailIntegration.email': email,
    'gmailIntegration.encryptedAccessToken': encryptSecret(tokens.access_token),
    'gmailIntegration.tokenExpiry': tokens.expiry_date ? new Date(tokens.expiry_date) : undefined,
    'gmailIntegration.scopes': GMAIL_MINIMUM_SCOPES,
    'gmailIntegration.connectedAt': new Date(),
    'gmailIntegration.connectedBy': params.userId,
  };
  if (tokens.refresh_token) {
    updateData['gmailIntegration.encryptedRefreshToken'] = encryptSecret(tokens.refresh_token);
  }

  await Organization.updateOne({ _id: params.organizationId }, { $set: updateData });
  return { email };
}

export async function disconnectGmail(organizationId: string): Promise<void> {
  await Organization.updateOne(
    { _id: organizationId },
    {
      $set: {
        'gmailIntegration.connected': false,
      },
      $unset: {
        'gmailIntegration.encryptedAccessToken': '',
        'gmailIntegration.encryptedRefreshToken': '',
        'gmailIntegration.tokenExpiry': '',
      },
    }
  );
}

async function getAuthorizedGmailClient(organizationId: string) {
  const org = await Organization.findById(organizationId).select(
    '+gmailIntegration.encryptedAccessToken +gmailIntegration.encryptedRefreshToken'
  );
  if (!org || !org.gmailIntegration?.connected || !org.gmailIntegration.encryptedAccessToken) {
    throw Errors.badRequest('Gmail account is not connected for this organization.');
  }

  const oauth2Client = createOAuthClient();
  const accessToken = decryptSecret(org.gmailIntegration.encryptedAccessToken);
  const refreshToken = org.gmailIntegration.encryptedRefreshToken
    ? decryptSecret(org.gmailIntegration.encryptedRefreshToken)
    : undefined;

  oauth2Client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
    expiry_date: org.gmailIntegration.tokenExpiry?.getTime(),
  });

  oauth2Client.on('tokens', async (newTokens) => {
    if (newTokens.access_token) {
      await Organization.updateOne(
        { _id: organizationId },
        {
          $set: {
            'gmailIntegration.encryptedAccessToken': encryptSecret(newTokens.access_token),
            ...(newTokens.expiry_date
              ? { 'gmailIntegration.tokenExpiry': new Date(newTokens.expiry_date) }
              : {}),
          },
        }
      ).catch(() => {});
    }
  });

  return {
    gmail: google.gmail({ version: 'v1', auth: oauth2Client }),
    senderEmail: org.gmailIntegration.email || '',
    org,
  };
}

function buildMimeMessage(params: {
  from: string;
  to: string;
  subject: string;
  bodyHtml: string;
  unsubscribeUrl?: string;
  attachments?: { filename: string; mimeType: string; content: Buffer }[];
}): string {
  const boundary = `gbf_bound_${Date.now().toString(36)}`;
  const headers = [
    `From: ${params.from}`,
    `To: ${params.to}`,
    `Subject: =?UTF-8?B?${Buffer.from(params.subject).toString('base64')}?=`,
    'MIME-Version: 1.0',
  ];

  if (params.unsubscribeUrl) {
    headers.push(`List-Unsubscribe: <${params.unsubscribeUrl}>`);
    headers.push('List-Unsubscribe-Post: List-Unsubscribe=One-Click');
  }

  const htmlWithOptOut = params.unsubscribeUrl
    ? `${params.bodyHtml}<hr/><p style="font-size:12px;color:#666;">To opt out of future messages, <a href="${params.unsubscribeUrl}">unsubscribe here</a>.</p>`
    : params.bodyHtml;

  if (!params.attachments?.length) {
    headers.push('Content-Type: text/html; charset="UTF-8"');
    headers.push('');
    headers.push(htmlWithOptOut);
    return Buffer.from(headers.join('\r\n')).toString('base64url');
  }

  headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
  headers.push('');
  headers.push(`--${boundary}`);
  headers.push('Content-Type: text/html; charset="UTF-8"');
  headers.push('Content-Transfer-Encoding: 7bit');
  headers.push('');
  headers.push(htmlWithOptOut);

  for (const att of params.attachments) {
    headers.push(`--${boundary}`);
    headers.push(`Content-Type: ${att.mimeType}; name="${att.filename}"`);
    headers.push(`Content-Disposition: attachment; filename="${att.filename}"`);
    headers.push('Content-Transfer-Encoding: base64');
    headers.push('');
    headers.push(att.content.toString('base64'));
  }

  headers.push(`--${boundary}--`);
  return Buffer.from(headers.join('\r\n')).toString('base64url');
}

export async function assertRecipientNotSuppressed(
  organizationId: string,
  email: string
): Promise<void> {
  const normalized = email.trim().toLowerCase();
  const domain = normalized.split('@')[1];
  const suppressed = await SuppressionList.findOne({
    organizationId,
    $or: [{ email: normalized }, ...(domain ? [{ domain }] : [])],
  }).lean();
  if (suppressed) {
    throw Errors.badRequest(`Recipient is suppressed (${suppressed.reason})`);
  }
}

export async function sendOrDraftBuyerEmail(params: {
  organizationId: string;
  userId: string;
  userName: string;
  buyerId: string;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  attachmentIds?: string[];
  mode: 'send' | 'draft';
  campaignId?: string;
  recipientRecordId?: string;
  followUpNumber?: number;
}) {
  const buyer = await Buyer.findOne({
    _id: params.buyerId,
    organizationId: params.organizationId,
    isMerged: false,
  });
  if (!buyer || !buyer.email) {
    throw Errors.badRequest('Buyer does not have a valid email address');
  }
  if (buyer.emailStatus === 'Invalid') {
    throw Errors.badRequest('Cannot send to an email marked Invalid');
  }
  if (buyer.leadStatus === 'Unsubscribed') {
    throw Errors.badRequest('Buyer has unsubscribed from outreach');
  }

  await assertRecipientNotSuppressed(params.organizationId, buyer.email);

  const { gmail, senderEmail } = await getAuthorizedGmailClient(params.organizationId);

  const attachments: { filename: string; mimeType: string; content: Buffer }[] = [];
  const attachmentNames: string[] = [];
  if (params.attachmentIds?.length) {
    const docs = await Attachment.find({
      _id: { $in: params.attachmentIds },
      organizationId: params.organizationId,
      scanStatus: 'clean',
    });
    for (const doc of docs) {
      const content = await readAttachmentBuffer(doc);
      attachments.push({ filename: doc.originalName, mimeType: doc.mimeType, content });
      attachmentNames.push(doc.originalName);
    }
  }

  const unsubToken = signUnsubscribeToken(
    params.organizationId,
    buyer._id.toString(),
    buyer.email
  );
  const unsubscribeUrl = `${env.API_PUBLIC_URL}/api/v1/public/unsubscribe?token=${encodeURIComponent(unsubToken)}`;

  const raw = buildMimeMessage({
    from: senderEmail,
    to: buyer.email,
    subject: params.subject,
    bodyHtml: params.bodyHtml,
    unsubscribeUrl,
    attachments,
  });

  if (params.mode === 'draft') {
    const draftResp = await gmail.users.drafts.create({
      userId: 'me',
      requestBody: { message: { raw } },
    });
    const history = await EmailHistory.create({
      organizationId: params.organizationId,
      buyerId: buyer._id,
      campaignId: params.campaignId,
      recipientRecordId: params.recipientRecordId,
      senderUserId: params.userId,
      senderEmail,
      recipientEmail: buyer.email,
      subject: params.subject,
      bodyHtml: params.bodyHtml,
      bodyText: params.bodyText,
      attachmentIds: params.attachmentIds || [],
      attachmentNames,
      provider: 'draft',
      providerMessageId: draftResp.data.message?.id || undefined,
      threadId: draftResp.data.message?.threadId || undefined,
      status: 'draft',
      followUpNumber: params.followUpNumber || 0,
    });
    return history;
  }

  try {
    const sendResp = await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw },
    });

    const history = await EmailHistory.create({
      organizationId: params.organizationId,
      buyerId: buyer._id,
      campaignId: params.campaignId,
      recipientRecordId: params.recipientRecordId,
      senderUserId: params.userId,
      senderEmail,
      recipientEmail: buyer.email,
      subject: params.subject,
      bodyHtml: params.bodyHtml,
      bodyText: params.bodyText,
      attachmentIds: params.attachmentIds || [],
      attachmentNames,
      provider: 'gmail',
      providerMessageId: sendResp.data.id || undefined,
      threadId: sendResp.data.threadId || undefined,
      status: 'sent',
      sentAt: new Date(),
      followUpNumber: params.followUpNumber || 0,
    });

    if (['New', 'Researching', 'Verified', 'Qualified'].includes(buyer.leadStatus)) {
      buyer.leadStatus = 'Contacted';
      await buyer.save();
    }

    await logActivity({
      organizationId: params.organizationId,
      userId: params.userId,
      userName: params.userName,
      buyerId: buyer._id.toString(),
      campaignId: params.campaignId,
      type: 'email_sent',
      title: `Email sent to ${buyer.companyName}`,
      description: `Subject: ${params.subject}`,
    });

    return history;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gmail send failed';
    await EmailHistory.create({
      organizationId: params.organizationId,
      buyerId: buyer._id,
      campaignId: params.campaignId,
      recipientRecordId: params.recipientRecordId,
      senderUserId: params.userId,
      senderEmail,
      recipientEmail: buyer.email,
      subject: params.subject,
      bodyHtml: params.bodyHtml,
      bodyText: params.bodyText,
      attachmentIds: params.attachmentIds || [],
      attachmentNames,
      provider: 'gmail',
      status: 'failed',
      errorMessage: message,
      followUpNumber: params.followUpNumber || 0,
    });
    throw Errors.badRequest(`Gmail send error: ${message}`);
  }
}

/**
 * Polls Gmail threads for replies and mailer-daemon bounces for sent outreach messages.
 */
export async function syncGmailRepliesAndBounces(organizationId: string): Promise<{
  checkedThreads: number;
  repliesDetected: number;
  bouncesDetected: number;
}> {
  const { gmail, senderEmail } = await getAuthorizedGmailClient(organizationId);
  const sentMessages = await EmailHistory.find({
    organizationId,
    status: 'sent',
    threadId: { $exists: true, $ne: null },
  })
    .sort({ sentAt: -1 })
    .limit(50);

  let repliesDetected = 0;
  let bouncesDetected = 0;

  for (const msg of sentMessages) {
    if (!msg.threadId) continue;
    try {
      const thread = await gmail.users.threads.get({ userId: 'me', id: msg.threadId });
      const messages = thread.data.messages || [];
      for (const m of messages) {
        if (m.id === msg.providerMessageId) continue;
        const headers = m.payload?.headers || [];
        const fromHeader =
          headers.find((h) => h.name?.toLowerCase() === 'from')?.value?.toLowerCase() || '';
        const snippet = m.snippet || '';

        if (
          fromHeader.includes('mailer-daemon') ||
          fromHeader.includes('postmaster') ||
          /delivery status notification|address not found|undeliverable/i.test(snippet)
        ) {
          msg.status = 'bounced';
          msg.bouncedAt = new Date();
          msg.bounceReason = snippet.slice(0, 300);
          await msg.save();

          await SuppressionList.updateOne(
            { organizationId, email: msg.recipientEmail },
            {
              $setOnInsert: {
                organizationId,
                email: msg.recipientEmail,
                buyerId: msg.buyerId,
                reason: 'hard_bounce',
                notes: msg.bounceReason,
              },
            },
            { upsert: true }
          );

          await Buyer.updateOne(
            { _id: msg.buyerId, organizationId },
            { $set: { emailStatus: 'Invalid' } }
          );

          if (msg.campaignId) {
            await CampaignRecipient.updateMany(
              { campaignId: msg.campaignId, buyerId: msg.buyerId, status: { $in: ['pending', 'queued', 'sent'] } },
              { $set: { status: 'bounced', bouncedAt: new Date() } }
            );
            await Campaign.updateOne(
              { _id: msg.campaignId },
              { $inc: { 'metrics.bounced': 1 } }
            );
          }

          bouncesDetected++;
          break;
        } else if (fromHeader && !fromHeader.includes(senderEmail.toLowerCase())) {
          msg.status = 'replied';
          msg.repliedAt = new Date();
          msg.replySnippet = snippet.slice(0, 300);
          await msg.save();

          await Buyer.updateOne(
            { _id: msg.buyerId, organizationId },
            { $set: { leadStatus: 'Replied' } }
          );

          // Cancel pending follow-ups for this buyer in the campaign
          if (msg.campaignId) {
            await CampaignRecipient.updateMany(
              {
                campaignId: msg.campaignId,
                buyerId: msg.buyerId,
                status: { $in: ['pending', 'queued'] },
              },
              { $set: { status: 'cancelled' } }
            );
            await CampaignRecipient.updateOne(
              { _id: msg.recipientRecordId },
              { $set: { status: 'replied', repliedAt: new Date() } }
            );
            await Campaign.updateOne(
              { _id: msg.campaignId },
              { $inc: { 'metrics.replied': 1 } }
            );
          }

          repliesDetected++;
          break;
        }
      }
    } catch {
      // Skip thread errors gracefully
    }
  }

  return {
    checkedThreads: sentMessages.length,
    repliesDetected,
    bouncesDetected,
  };
}
