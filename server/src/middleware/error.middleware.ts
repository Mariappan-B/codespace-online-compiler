import type { NextFunction, Request, Response } from 'express';
import { AppError, isMysqlError } from '../utils/errors.js';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      message: err.message,
      code: err.code,
    });
    return;
  }

  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    res.status(400).json({
      message: 'Invalid JSON payload.',
      code: 'INVALID_JSON',
    });
    return;
  }

  if (isMysqlError(err)) {
    if (err.code === 'ER_DUP_ENTRY') {
      res.status(409).json({
        message: 'A record with that value already exists.',
        code: 'CONFLICT',
      });
      return;
    }
    if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_ROW_IS_REFERENCED_2') {
      res.status(400).json({
        message: 'Referenced resource does not exist or cannot be modified.',
        code: 'REFERENCE_ERROR',
      });
      return;
    }
    if (err.code === 'ECONNREFUSED' || err.code === 'PROTOCOL_CONNECTION_LOST' || err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error('Database connectivity error:', err.code);
      res.status(503).json({
        message: 'Database service is currently unavailable.',
        code: 'DATABASE_UNAVAILABLE',
      });
      return;
    }
    console.error('Unhandled database error:', err.code);
    res.status(500).json({
      message: 'A database error occurred.',
      code: 'DATABASE_ERROR',
    });
    return;
  }

  console.error('Unhandled server error:', err);
  res.status(500).json({
    message: 'Internal server error.',
    code: 'INTERNAL_ERROR',
  });
}
