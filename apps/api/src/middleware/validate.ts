import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { stripMongoOperators } from '../utils/sanitize';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const sanitized = stripMongoOperators(req.body);
      req.body = schema.parse(sanitized);
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const sanitized = stripMongoOperators(req.query);
      req.query = schema.parse(sanitized) as unknown as Request['query'];
      next();
    } catch (err) {
      next(err);
    }
  };
}
