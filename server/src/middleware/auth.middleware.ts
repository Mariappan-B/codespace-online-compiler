import type { NextFunction, Request, Response } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import type { RowDataPacket } from 'mysql2/promise';
import { getPool } from '../database/connection.js';
import { AppError } from '../utils/errors.js';

export interface AuthenticatedUser {
  id: number;
  name: string;
  email: string;
  jti: string;
  tokenExp?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new AppError(500, 'Authentication is not configured. Set JWT_SECRET in server/.env.', 'AUTH_CONFIG_ERROR');
  }
  return secret;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  return token || null;
}

interface TokenClaims extends JwtPayload {
  sub?: string;
  email?: string;
  jti?: string;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');
    }

    const secret = getJwtSecret();
    let decoded: TokenClaims;
    try {
      const verified = jwt.verify(token, secret);
      if (typeof verified === 'string') {
        throw new AppError(401, 'Invalid authentication token.', 'INVALID_TOKEN');
      }
      decoded = verified as TokenClaims;
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(401, 'Invalid or expired authentication token.', 'INVALID_TOKEN');
    }

    const userId = Number(decoded.sub);
    const jti = decoded.jti;
    if (!Number.isSafeInteger(userId) || userId <= 0 || !jti) {
      throw new AppError(401, 'Invalid authentication token payload.', 'INVALID_TOKEN');
    }

    const pool = getPool();

    const [revokedRows] = await pool.query<RowDataPacket[]>(
      'SELECT jti FROM revoked_tokens WHERE jti = ? LIMIT 1',
      [jti]
    );
    if (revokedRows.length > 0) {
      throw new AppError(401, 'Session has been logged out. Please log in again.', 'TOKEN_REVOKED');
    }

    const [userRows] = await pool.query<RowDataPacket[]>(
      'SELECT id, name, email FROM users WHERE id = ? LIMIT 1',
      [userId]
    );
    if (userRows.length === 0) {
      throw new AppError(401, 'User account no longer exists.', 'UNAUTHORIZED');
    }

    const userRow = userRows[0];
    req.user = {
      id: Number(userRow.id),
      name: String(userRow.name),
      email: String(userRow.email),
      jti,
      tokenExp: decoded.exp,
    };

    next();
  } catch (error) {
    next(error);
  }
}
