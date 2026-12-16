import dns from 'dns';
import request from 'supertest';
import { createApp } from '../src/app';
import { signUnsubscribeToken } from '../src/config/crypto';
import {
  Buyer,
  Campaign,
  CampaignRecipient,
  Organization,
  SuppressionList,
} from '../src/models';
import { validateEmailAddress } from '../src/services/emailValidationService';
import { normalizePhoneNumber } from '../src/services/phoneService';
import { sanitizeSpreadsheetCell } from '../src/utils/sanitize';

const app = createApp();

describe('Global Buyer Finder AI — Full Backend Integration Suite', () => {
  let orgAToken = '';
  let orgAId = '';
  let orgBToken = '';
  let productId = '';
  let buyer1Id = '';
  let buyer2Id = '';

  it('registers two separate organizations and enforces auth + RBAC + org isolation', async () => {
    const regA = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice Exporter',
      email: 'alice@org-a.example.com',
      password: 'Password123!',
      organizationName: 'Org A Exports',
      country: 'India',
    });
    expect(regA.status).toBe(201);
    expect(regA.body.success).toBe(true);
    orgAToken = regA.body.data.tokens.accessToken;
    orgAId = regA.body.data.user.organizationId;

    const regB = await request(app).post('/api/v1/auth/register').send({
      name: 'Bob Importer',
      email: 'bob@org-b.example.com',
      password: 'Password123!',
      organizationName: 'Org B Imports',
    });
    expect(regB.status).toBe(201);
    orgBToken = regB.body.data.tokens.accessToken;

    // Invite a Read-only Viewer in Org A
    const inviteRes = await request(app)
      .post('/api/v1/admin/team/invite')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        name: 'Vera Viewer',
        email: 'vera@org-a.example.com',
        role: 'viewer',
        password: 'Password123!',
      });
    expect(inviteRes.status).toBe(201);

    const viewerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'vera@org-a.example.com',
      password: 'Password123!',
    });
    expect(viewerLogin.status).toBe(200);
    const viewerToken = viewerLogin.body.data.tokens.accessToken;

    // Viewer cannot create products (RBAC enforced server-side)
    const forbiddenProduct = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        name: 'Blocked Product',
        category: 'Wellness',
        description: 'Should be rejected for viewer role',
      });
    expect(forbiddenProduct.status).toBe(403);
  });

  it('creates product profiles and prevents cross-organization data access', async () => {
    const prodRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        name: 'Hand-Hammered Singing Bowls',
        offeringType: 'product',
        category: 'Wellness',
        description: 'Artisan bronze singing bowls for holistic studios and wholesalers',
        targetCountries: ['United States', 'Germany'],
        targetBuyerCategories: ['Wellness store', 'Wholesaler'],
        keywords: ['singing bowls', 'sound healing', 'meditation'],
        uniqueSellingPoints: ['7-metal alloy', 'Wholesale MOQ 50'],
      });
    expect(prodRes.status).toBe(201);
    productId = prodRes.body.data._id;

    // Org B cannot read Org A's product
    const crossOrg = await request(app)
      .get(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${orgBToken}`);
    expect(crossOrg.status).toBe(404);
  });

  it('creates buyers, detects exact/fuzzy duplicates, allows multiple contacts per company, and merges records', async () => {
    const b1 = await request(app)
      .post('/api/v1/buyers')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        companyName: 'Houston Sound Wellness LLC',
        contactName: 'Jane Doe',
        designation: 'Buyer',
        email: 'jane@houstonsound.example.com',
        phone: '(713) 555-0199',
        website: 'https://houstonsound.example.com',
        country: 'United States',
        state: 'Texas',
        city: 'Houston',
        buyerType: 'Wellness store',
        productId,
        relevanceEvidence: ['Sells singing bowls and meditation props wholesale'],
      });
    expect(b1.status).toBe(201);
    expect(b1.body.data.normalizedPhone).toBe('+17135550199');
    buyer1Id = b1.body.data._id;

    // Duplicate email rejected with 409 conflict
    const dupAttempt = await request(app)
      .post('/api/v1/buyers')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        companyName: 'Houston Sound Wellness',
        email: 'JANE@houstonsound.example.com',
        country: 'United States',
      });
    expect(dupAttempt.status).toBe(409);

    // Distinct contact at same company is permitted
    const secondContact = await request(app)
      .post('/api/v1/buyers')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        companyName: 'Houston Sound Wellness LLC',
        contactName: 'Mark Smith',
        designation: 'Operations Lead',
        email: 'mark@houstonsound.example.com',
        website: 'https://houstonsound.example.com',
        country: 'United States',
        city: 'Houston',
      });
    expect(secondContact.status).toBe(201);
    buyer2Id = secondContact.body.data._id;

    // Merge buyer2 into buyer1
    const mergeRes = await request(app)
      .post('/api/v1/buyers/merge')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        primaryBuyerId: buyer1Id,
        duplicateBuyerIds: [buyer2Id],
      });
    expect(mergeRes.status).toBe(200);
    const mergedCheck = await Buyer.findById(buyer2Id);
    expect(mergedCheck?.isMerged).toBe(true);
  });

  it('handles Excel template download, TSV preview, formula-injection sanitization, mapped import & export', async () => {
    expect(sanitizeSpreadsheetCell('=CMD("calc")')).toBe("'=CMD(\"calc\")");
    expect(sanitizeSpreadsheetCell('+1234')).toBe("'+1234");

    const tpl = await request(app)
      .get('/api/v1/buyers/import/template')
      .set('Authorization', `Bearer ${orgAToken}`);
    expect(tpl.status).toBe(200);

    const preview = await request(app)
      .post('/api/v1/buyers/import/preview')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        pastedText:
          'Company Name\tEmail\tCountry\tBuyer Type\nBerlin Yoga Imports\tinfo@berlinyoga.example.com\tGermany\tImporter\n=EVIL()\tbad-email\tGermany\tRetailer',
      });
    expect(preview.status).toBe(200);
    expect(preview.body.data.rows.length).toBe(2);

    const imported = await request(app)
      .post('/api/v1/buyers/import')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        rows: preview.body.data.rows,
        columnMapping: preview.body.data.suggestedMapping,
        productId,
      });
    expect(imported.status).toBe(201);
    expect(imported.body.data.successful).toBe(1);
    expect(imported.body.data.failed).toBe(1);

    const exported = await request(app)
      .post('/api/v1/buyers/export')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({ format: 'xlsx', columns: ['buyerId', 'companyName', 'email', 'leadScore'] });
    expect(exported.status).toBe(200);
    expect(exported.headers['content-type']).toContain('spreadsheetml');
  });

  it('validates emails (syntax, disposable, role-based, mocked MX) and E.164 phone numbers', async () => {
    jest
      .spyOn(dns.promises, 'resolveMx')
      .mockResolvedValue([{ exchange: 'mx.example.com', priority: 10 }]);

    const badSyntax = await validateEmailAddress({
      organizationId: orgAId,
      email: 'not-an-email',
    });
    expect(badSyntax.status).toBe('Invalid');

    const disposable = await validateEmailAddress({
      organizationId: orgAId,
      email: 'buyer@mailinator.com',
    });
    expect(disposable.status).toBe('Invalid');

    const roleBased = await validateEmailAddress({
      organizationId: orgAId,
      email: 'sales@valid-corp.example.com',
    });
    expect(roleBased.status).toBe('Risky');
    expect(roleBased.checks.isRoleBased).toBe(true);

    const validPersonal = await validateEmailAddress({
      organizationId: orgAId,
      email: 'elena@valid-corp.example.com',
      buyerId: buyer1Id,
    });
    expect(validPersonal.status).toBe('Validated');
    expect(validPersonal.reason).toContain('not individual mailbox existence');

    const phoneCheck = normalizePhoneNumber('+44 20 7946 0112 ext. 402', 'United Kingdom');
    expect(phoneCheck.normalizedPhone).toBe('+442079460112');
    expect(phoneCheck.extension).toBe('402');
    expect(phoneCheck.isValidFormat).toBe(true);
  });

  it('runs AI classification, keyword generation, email generation, and configurable lead scoring', async () => {
    const kwRes = await request(app)
      .post('/api/v1/ai/generate-keywords')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        productId,
        country: 'United States',
        state: 'Texas',
        city: 'Houston',
        buyerCategory: 'Wellness store',
      });
    expect(kwRes.status).toBe(200);
    expect(kwRes.body.data.keywords.length).toBeGreaterThan(0);

    const classifyRes = await request(app)
      .post('/api/v1/ai/classify')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({ buyerId: buyer1Id, productId });
    expect(classifyRes.status).toBe(200);
    expect(classifyRes.body.data.leadScore).toBeGreaterThanOrEqual(40);
    expect(classifyRes.body.data.scoreBreakdown).toBeDefined();

    // Insufficient evidence returns Unknown / needsReview
    const emptyBuyer = await request(app)
      .post('/api/v1/buyers')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({ companyName: 'Mystery Entity Corp' });
    const emptyClassify = await request(app)
      .post('/api/v1/ai/classify')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({ buyerId: emptyBuyer.body.data._id, productId });
    expect(emptyClassify.status).toBe(200);
    expect(emptyClassify.body.data.classification.buyerType).toBe('Unknown');
    expect(emptyClassify.body.data.classification.needsReview).toBe(true);

    const genEmail = await request(app)
      .post('/api/v1/ai/generate-email')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        buyerId: buyer1Id,
        productId,
        templateType: 'Wholesale business inquiry',
      });
    expect(genEmail.status).toBe(200);
    expect(genEmail.body.data.bodyText).toContain('Houston Sound Wellness LLC');
  });

  it('executes authorized search job without fabricating data when provider keys are unconfigured', async () => {
    const searchRes = await request(app)
      .post('/api/v1/search')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        productId,
        country: 'United States',
        state: 'Texas',
        city: 'Houston',
        keywords: ['singing bowls wellness'],
        dataSources: ['google_places'],
        maxResults: 10,
      });
    expect(searchRes.status).toBe(202);
    const jobId = searchRes.body.data._id;

    // Wait briefly for in-memory queue execution
    await new Promise((r) => setTimeout(r, 150));

    const jobDetail = await request(app)
      .get(`/api/v1/search/${jobId}`)
      .set('Authorization', `Bearer ${orgAToken}`);
    expect(jobDetail.status).toBe(200);
    expect(jobDetail.body.data.job.status).toBe('completed');
    // Crucial: zero fake results generated when API key is missing
    expect(jobDetail.body.data.results.length).toBe(0);
    expect(jobDetail.body.data.job.errorMessage).toContain('not configured');
  });

  it('enforces campaign approval gate, suppression list, idempotent recipients, and one-click unsubscribe', async () => {
    // Enable mock Gmail connection flag on Org A for campaign start gate test
    await Organization.updateOne(
      { _id: orgAId },
      { $set: { 'gmailIntegration.connected': true, 'gmailIntegration.email': 'sender@org-a.example.com' } }
    );

    const campRes = await request(app)
      .post('/api/v1/campaigns')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        name: 'US Wellness Launch',
        productId,
        buyerIds: [buyer1Id],
        subject: 'Wholesale Singing Bowls for {{companyName}}',
        bodyText: 'Hello {{contactName}}, sharing our singing bowls wholesale catalogue.',
      });
    expect(campRes.status).toBe(201);
    const campaignId = campRes.body.data.campaign._id;

    // Cannot start unapproved draft campaign
    const startBeforeApprove = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/start`)
      .set('Authorization', `Bearer ${orgAToken}`);
    expect(startBeforeApprove.status).toBe(400);

    // Approve campaign
    const approveRes = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/approve`)
      .set('Authorization', `Bearer ${orgAToken}`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('approved');

    // Verify idempotency key uniqueness on CampaignRecipient
    const recipient = await CampaignRecipient.findOne({ campaignId, buyerId: buyer1Id });
    expect(recipient?.idempotencyKey).toBe(`${campaignId}:${buyer1Id}:1`);

    // Unsubscribe link puts buyer in SuppressionList and cancels pending campaign recipients
    const token = signUnsubscribeToken(orgAId, buyer1Id, 'jane@houstonsound.example.com');
    const unsubRes = await request(app).get(`/api/v1/public/unsubscribe?token=${encodeURIComponent(token)}`);
    expect(unsubRes.status).toBe(200);
    expect(unsubRes.text).toContain('unsubscribed');

    const sup = await SuppressionList.findOne({
      organizationId: orgAId,
      email: 'jane@houstonsound.example.com',
    });
    expect(sup?.reason).toBe('unsubscribed');

    const updatedRecipient = await CampaignRecipient.findById(recipient?._id);
    expect(updatedRecipient?.status).toBe('unsubscribed');

    // Verify analytics & reporting endpoints return live database metrics
    const dashRes = await request(app)
      .get('/api/v1/analytics/dashboard')
      .set('Authorization', `Bearer ${orgAToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.summaryCards.totalBuyersDiscovered).toBeGreaterThanOrEqual(2);

    const reportsRes = await request(app)
      .get('/api/v1/analytics/reports')
      .set('Authorization', `Bearer ${orgAToken}`);
    expect(reportsRes.status).toBe(200);
    expect(reportsRes.body.data.kpis).toBeDefined();

    await Campaign.deleteOne({ _id: campaignId });
  });
});
