import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getPool } from '../../database/connection.js';
import { getJwtSecret } from '../../middleware/auth.middleware.js';
import { AppError, isMysqlError } from '../../utils/errors.js';
import { requireNonEmptyString, validateEmail, validatePassword } from '../../utils/validation.js';

const BCRYPT_ROUNDS = 12;

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

interface UserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  created_at: Date;
  updated_at: Date;
}

function toPublicUser(row: Pick<UserRow, 'id' | 'name' | 'email' | 'created_at' | 'updated_at'>): PublicUser {
  return {
    id: Number(row.id),
    name: String(row.name),
    email: String(row.email),
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

function signAuthToken(user: { id: number; email: string }): string {
  const secret = getJwtSecret();
  const expiresIn = (process.env.JWT_EXPIRES_IN || '7d') as SignOptions['expiresIn'];
  const jti = crypto.randomUUID();
  return jwt.sign(
    {
      sub: String(user.id),
      email: user.email,
      jti,
    },
    secret,
    { expiresIn }
  );
}

export async function registerUser(input: {
  name?: unknown;
  username?: unknown;
  email?: unknown;
  password?: unknown;
}): Promise<{ user: PublicUser; token: string }> {
  const rawName = input.name ?? input.username;
  const name = requireNonEmptyString(rawName, 'Name', { minLength: 2, maxLength: 100 });
  const email = validateEmail(input.email);
  const password = validatePassword(input.password);

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const pool = getPool();

  try {
    const [result] = await pool.query<ResultSetHeader>(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
      [name, email, passwordHash]
    );

    const [rows] = await pool.query<UserRow[]>(
      'SELECT id, name, email, created_at, updated_at FROM users WHERE id = ? LIMIT 1',
      [result.insertId]
    );

    if (rows.length === 0) {
      throw new AppError(500, 'Failed to load newly created user.', 'USER_CREATE_ERROR');
    }

    const user = toPublicUser(rows[0]);
    const token = signAuthToken(user);
    return { user, token };
  } catch (error) {
    if (isMysqlError(error) && error.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'An account with this email already exists.', 'EMAIL_ALREADY_EXISTS');
    }
    throw error;
  }
}

export async function loginUser(input: {
  email?: unknown;
  password?: unknown;
}): Promise<{ user: PublicUser; token: string }> {
  const email = validateEmail(input.email);
  const password = requireNonEmptyString(input.password, 'Password', { minLength: 1, maxLength: 128, trim: false });

  const pool = getPool();
  const [rows] = await pool.query<UserRow[]>(
    'SELECT id, name, email, password_hash, created_at, updated_at FROM users WHERE email = ? LIMIT 1',
    [email]
  );

  if (rows.length === 0) {
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const row = rows[0];
  const passwordMatches = await bcrypt.compare(password, row.password_hash);
  if (!passwordMatches) {
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const user = toPublicUser(row);
  const token = signAuthToken(user);
  return { user, token };
}

export async function logoutToken(params: {
  jti: string;
  userId: number;
  tokenExp?: number;
}): Promise<void> {
  const expiresAt = params.tokenExp
    ? new Date(params.tokenExp * 1000)
    : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const pool = getPool();
  await pool.query(
    'INSERT IGNORE INTO revoked_tokens (jti, user_id, expires_at) VALUES (?, ?, ?)',
    [params.jti, params.userId, expiresAt]
  );
  await pool.query('DELETE FROM revoked_tokens WHERE expires_at < UTC_TIMESTAMP()');
}

export async function getUserProfile(userId: number): Promise<PublicUser> {
  const pool = getPool();
  const [rows] = await pool.query<UserRow[]>(
    'SELECT id, name, email, created_at, updated_at FROM users WHERE id = ? LIMIT 1',
    [userId]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
  }

  return toPublicUser(rows[0]);
}
