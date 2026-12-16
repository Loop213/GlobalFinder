import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { swaggerSpec } from './config/swagger';
import { errorHandler } from './middleware/errorHandler';
import { apiRateLimiter } from './middleware/rateLimit';
import adminRoutes from './routes/adminRoutes';
import aiRoutes from './routes/aiRoutes';
import analyticsRoutes from './routes/analyticsRoutes';
import authRoutes from './routes/authRoutes';
import buyerRoutes from './routes/buyerRoutes';
import campaignRoutes from './routes/campaignRoutes';
import fileRoutes from './routes/fileRoutes';
import integrationRoutes from './routes/integrationRoutes';
import productRoutes from './routes/productRoutes';
import publicRoutes from './routes/publicRoutes';
import searchRoutes from './routes/searchRoutes';
import verificationRoutes from './routes/verificationRoutes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  const allowedOrigins = Array.from(
    new Set(
      [
        ...env.CORS_ORIGINS.split(','),
        env.FRONTEND_URL,
        'https://global-finder-l2x6.vercel.app',
      ]
        .map((s) => s.trim().replace(/\/$/, ''))
        .filter(Boolean)
    )
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || env.NODE_ENV === 'test') {
          callback(null, true);
        } else {
          callback(new Error('CORS origin not allowed'));
        }
      },
      credentials: true,
    })
  );

  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  if (env.NODE_ENV === 'development') {
    app.use(morgan('dev'));
  }

  app.get('/health', (_req, res) => {
    res.json({
      success: true,
      service: 'global-buyer-finder-api',
      version: 'v1',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.get('/api-docs.json', (_req, res) => res.json(swaggerSpec));

  app.use('/api/v1', apiRateLimiter);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/products', productRoutes);
  app.use('/api/v1/buyers', buyerRoutes);
  app.use('/api/v1/search', searchRoutes);
  app.use('/api/v1/verification', verificationRoutes);
  app.use('/api/v1/ai', aiRoutes);
  app.use('/api/v1/campaigns', campaignRoutes);
  app.use('/api/v1/integrations', integrationRoutes);
  app.use('/api/v1/files', fileRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/public', publicRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'API endpoint not found' },
    });
  });

  app.use(errorHandler);
  return app;
}
