import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { AppError } from '../utils/errors';
import { logger } from '../config/logger';
import { env } from '../config/env';

interface PgError extends Error {
  code?: string;
  constraint?: string;
  detail?: string;
}

export function notFoundHandler(req: Request, res: Response) {
  return res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.details ? { errors: err.details } : {}),
    });
  }

  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      success: false,
      message: `File upload error: ${err.message}`,
    });
  }

  const pgErr = err as PgError;
  if (pgErr && typeof pgErr.code === 'string') {
    // PostgreSQL unique violation
    if (pgErr.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'A record with this unique value already exists',
        ...(env.NODE_ENV === 'development' && pgErr.detail ? { errors: { detail: pgErr.detail } } : {}),
      });
    }
    // PostgreSQL exclusion constraint violation (double-booking!)
    if (pgErr.code === '23P01') {
      return res.status(409).json({
        success: false,
        message: 'Double-booking conflict: equipment or operator already has an active allocation in that time window (including travel time)',
      });
    }
    // PostgreSQL foreign key violation
    if (pgErr.code === '23503') {
      return res.status(409).json({
        success: false,
        message: 'Operation violates a relational integrity constraint',
      });
    }
    // PostgreSQL check constraint violation
    if (pgErr.code === '23514') {
      return res.status(400).json({
        success: false,
        message: 'Value violates a database integrity check constraint',
      });
    }
    // Invalid UUID / input syntax
    if (pgErr.code === '22P02') {
      return res.status(400).json({
        success: false,
        message: 'Invalid identifier or input syntax',
      });
    }
  }

  const message = err instanceof Error ? err.message : 'Internal server error';
  logger.error('Unhandled server error', {
    method: req.method,
    url: req.originalUrl,
    error: message,
    stack: env.NODE_ENV === 'development' && err instanceof Error ? err.stack : undefined,
  });

  return res.status(500).json({
    success: false,
    message: env.NODE_ENV === 'production' ? 'Internal server error' : message,
  });
}
