import swaggerJsdoc from 'swagger-jsdoc';
import { env } from './env';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Global Buyer Finder AI REST API',
      version: '1.0.0',
      description:
        'Versioned B2B Lead Generation, Buyer Discovery, Validation, Gemini AI Classification, and Gmail Campaign Management API',
    },
    servers: [
      {
        url: `${env.API_PUBLIC_URL}/api/v1`,
        description: 'API v1 Server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  apis: ['./src/routes/*.ts'],
};

export const swaggerSpec = swaggerJsdoc(options);
