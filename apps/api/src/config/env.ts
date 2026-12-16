import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  FRONTEND_URL: z.string().default('http://localhost:3000'),
  API_PUBLIC_URL: z.string().default('http://localhost:4000'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/global_buyer_finder'),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  ALLOW_IN_MEMORY_QUEUE: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev-access-secret-change-in-production-32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-refresh-secret-change-in-production-32chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  ENCRYPTION_KEY: z
    .string()
    .min(16)
    .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:3000,https://global-finder-l2x6.vercel.app'),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_AUTH_REDIRECT_URI: z
    .string()
    .default('http://localhost:4000/api/v1/auth/google/callback'),
  GMAIL_OAUTH_REDIRECT_URI: z
    .string()
    .default('http://localhost:4000/api/v1/integrations/gmail/callback'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GOOGLE_PLACES_API_KEY: z.string().optional().default(''),
  GOOGLE_CSE_API_KEY: z.string().optional().default(''),
  GOOGLE_CSE_CX: z.string().optional().default(''),
  APOLLO_API_KEY: z.string().optional().default(''),
  HUNTER_API_KEY: z.string().optional().default(''),
  ZEROBOUNCE_API_KEY: z.string().optional().default(''),
  STORAGE_DRIVER: z.enum(['local', 's3', 'cloudinary']).default('local'),
  UPLOAD_LOCAL_DIR: z.string().default('./uploads'),
  MAX_UPLOAD_MB: z.coerce.number().default(15),
  S3_ENDPOINT: z.string().optional().default(''),
  S3_REGION: z.string().optional().default('us-east-1'),
  S3_BUCKET: z.string().optional().default(''),
  S3_ACCESS_KEY_ID: z.string().optional().default(''),
  S3_SECRET_ACCESS_KEY: z.string().optional().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().default('Global Buyer Finder AI <noreply@example.com>'),
  DEFAULT_DATA_RETENTION_DAYS: z.coerce.number().default(365),
  UNSUBSCRIBE_SECRET: z.string().default('dev-unsubscribe-hmac-secret-change-me'),
});

export const env = envSchema.parse(process.env);
