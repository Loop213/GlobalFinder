import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env';
import { Attachment, IAttachment } from '../models';
import { Errors } from '../utils/errors';

const EICAR_SIGNATURE = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

function scanBufferForThreats(buffer: Buffer): { clean: boolean; reason?: string } {
  const headHex = buffer.subarray(0, 4).toString('hex');
  // Reject Windows PE (MZ), ELF binaries, Mach-O executables
  if (headHex.startsWith('4d5a') || headHex === '7f454c46' || headHex === 'cafebabe' || headHex === 'feedfacf') {
    return { clean: false, reason: 'Executable binary signature rejected' };
  }
  if (buffer.includes(EICAR_SIGNATURE)) {
    return { clean: false, reason: 'EICAR test malware signature detected' };
  }
  return { clean: true };
}

function getLocalOrgDir(organizationId: string): string {
  return path.resolve(env.UPLOAD_LOCAL_DIR, organizationId);
}

export async function saveUploadedAttachment(params: {
  organizationId: string;
  userId: string;
  file: Express.Multer.File;
  category: IAttachment['category'];
  productId?: string;
}): Promise<IAttachment> {
  const scan = scanBufferForThreats(params.file.buffer);
  if (!scan.clean) {
    throw Errors.badRequest(`File blocked by security scanner: ${scan.reason}`);
  }

  const sha256 = crypto.createHash('sha256').update(params.file.buffer).digest('hex');
  const safeBase = params.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageKey = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeBase}`;

  let driver: 'local' | 's3' | 'cloudinary' = env.STORAGE_DRIVER;
  let publicUrl: string | undefined;

  if (driver === 'cloudinary' && env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) {
    const timestamp = Math.floor(Date.now() / 1000);
    const sigPayload = `folder=gbf/${params.organizationId}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`;
    const signature = crypto.createHash('sha1').update(sigPayload).digest('hex');
    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(params.file.buffer)], { type: params.file.mimetype }),
      safeBase
    );
    form.append('folder', `gbf/${params.organizationId}`);
    form.append('timestamp', String(timestamp));
    form.append('api_key', env.CLOUDINARY_API_KEY);
    form.append('signature', signature);

    const resp = await fetch(
      `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/auto/upload`,
      { method: 'POST', body: form }
    );
    if (!resp.ok) {
      driver = 'local';
    } else {
      const json = (await resp.json()) as { secure_url?: string };
      publicUrl = json.secure_url;
    }
  } else {
    driver = 'local';
  }

  if (driver === 'local') {
    const dir = getLocalOrgDir(params.organizationId);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, storageKey), params.file.buffer);
  }

  return Attachment.create({
    organizationId: params.organizationId,
    uploadedBy: params.userId,
    productId: params.productId || undefined,
    category: params.category,
    originalName: params.file.originalname,
    mimeType: params.file.mimetype,
    sizeBytes: params.file.size,
    storageDriver: driver,
    storageKey,
    publicUrl,
    sha256,
    scanStatus: 'clean',
    scanDetails: 'Passed magic-byte & signature verification',
  });
}

export async function readAttachmentBuffer(attachment: IAttachment): Promise<Buffer> {
  if (attachment.storageDriver === 'local') {
    const filePath = path.join(
      getLocalOrgDir(attachment.organizationId.toString()),
      attachment.storageKey
    );
    return fs.readFile(filePath);
  }
  if (attachment.publicUrl) {
    const resp = await fetch(attachment.publicUrl);
    if (!resp.ok) throw Errors.notFound('Attachment file could not be retrieved');
    return Buffer.from(await resp.arrayBuffer());
  }
  throw Errors.notFound('Attachment file unavailable');
}

export async function deleteAttachmentStorage(attachment: IAttachment): Promise<void> {
  if (attachment.storageDriver === 'local') {
    const filePath = path.join(
      getLocalOrgDir(attachment.organizationId.toString()),
      attachment.storageKey
    );
    await fs.unlink(filePath).catch(() => {});
  }
  await Attachment.deleteOne({ _id: attachment._id, organizationId: attachment.organizationId });
}
