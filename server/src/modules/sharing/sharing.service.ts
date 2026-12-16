import crypto from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getPool, withTransaction } from '../../database/connection.js';
import { AppError, isMysqlError } from '../../utils/errors.js';
import type { SupportedLanguage } from '../../utils/validation.js';

const SHARE_ID_REGEX = /^[A-Za-z0-9_-]{8,32}$/;
const MAX_EXPIRY_HOURS = 24 * 365; // 1 year

export interface ShareLinkRecord {
  shareId: string;
  programId: number;
  isActive: boolean;
  expiresAt: Date | null;
  createdAt: Date;
}

export interface SharedProgramView {
  shareId: string;
  programId: number;
  title: string;
  language: SupportedLanguage;
  sourceCode: string;
  stdin: string;
  authorName: string;
  readOnly: true;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date | null;
}

interface SharedProgramJoinRow extends RowDataPacket {
  share_id: string;
  program_id: number;
  is_active: number;
  revoked_at: Date | null;
  expires_at: Date | null;
  title: string;
  language: SupportedLanguage;
  source_code: string;
  stdin: string | null;
  is_public: number;
  program_created_at: Date;
  program_updated_at: Date;
  author_name: string;
}

function generateShareId(): string {
  return crypto.randomBytes(12).toString('base64url');
}

function parseExpiresAt(expiresInHours: unknown): Date | null {
  if (expiresInHours === undefined || expiresInHours === null) {
    return null;
  }
  if (typeof expiresInHours !== 'number' || !Number.isFinite(expiresInHours) || expiresInHours <= 0 || expiresInHours > MAX_EXPIRY_HOURS) {
    throw new AppError(
      400,
      `expiresInHours must be a positive number up to ${MAX_EXPIRY_HOURS}.`,
      'VALIDATION_ERROR'
    );
  }
  return new Date(Date.now() + expiresInHours * 60 * 60 * 1000);
}

export async function createShareLink(params: {
  programId: number;
  userId: number;
  expiresInHours?: unknown;
}): Promise<ShareLinkRecord> {
  const expiresAt = parseExpiresAt(params.expiresInHours);
  const pool = getPool();

  const [programRows] = await pool.query<RowDataPacket[]>(
    'SELECT id, user_id FROM programs WHERE id = ? LIMIT 1',
    [params.programId]
  );

  if (programRows.length === 0) {
    throw new AppError(404, 'Program not found.', 'PROGRAM_NOT_FOUND');
  }

  if (Number(programRows[0].user_id) !== params.userId) {
    throw new AppError(403, 'You do not have permission to share this program.', 'FORBIDDEN');
  }

  return withTransaction(async (conn) => {
    await conn.query(
      'UPDATE programs SET is_public = 1 WHERE id = ? AND user_id = ?',
      [params.programId, params.userId]
    );

    await conn.query(
      `UPDATE shared_programs
       SET is_active = 0, revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
       WHERE program_id = ? AND is_active = 1`,
      [params.programId]
    );

    for (let attempt = 0; attempt < 5; attempt++) {
      const shareId = generateShareId();
      try {
        const [result] = await conn.query<ResultSetHeader>(
          `INSERT INTO shared_programs (program_id, share_id, created_by, is_active, expires_at)
           VALUES (?, ?, ?, 1, ?)`,
          [params.programId, shareId, params.userId, expiresAt]
        );

        const [createdRows] = await conn.query<RowDataPacket[]>(
          'SELECT share_id, program_id, is_active, expires_at, created_at FROM shared_programs WHERE id = ? LIMIT 1',
          [result.insertId]
        );

        const row = createdRows[0];
        return {
          shareId: String(row.share_id),
          programId: Number(row.program_id),
          isActive: Boolean(row.is_active),
          expiresAt: row.expires_at ? new Date(row.expires_at) : null,
          createdAt: new Date(row.created_at),
        };
      } catch (err) {
        if (isMysqlError(err) && err.code === 'ER_DUP_ENTRY') {
          continue;
        }
        throw err;
      }
    }

    throw new AppError(500, 'Failed to generate a unique share ID.', 'SHARE_CREATE_ERROR');
  });
}

export async function revokeShareLinks(params: {
  programId: number;
  userId: number;
}): Promise<void> {
  const pool = getPool();
  const [programRows] = await pool.query<RowDataPacket[]>(
    'SELECT id, user_id FROM programs WHERE id = ? LIMIT 1',
    [params.programId]
  );

  if (programRows.length === 0) {
    throw new AppError(404, 'Program not found.', 'PROGRAM_NOT_FOUND');
  }

  if (Number(programRows[0].user_id) !== params.userId) {
    throw new AppError(403, 'You do not have permission to revoke sharing for this program.', 'FORBIDDEN');
  }

  await withTransaction(async (conn) => {
    await conn.query(
      `UPDATE shared_programs
       SET is_active = 0, revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
       WHERE program_id = ? AND is_active = 1`,
      [params.programId]
    );
    await conn.query(
      'UPDATE programs SET is_public = 0 WHERE id = ? AND user_id = ?',
      [params.programId, params.userId]
    );
  });
}

export async function getSharedProgramByShareId(rawShareId: string | string[] | undefined): Promise<SharedProgramView> {
  const shareId = Array.isArray(rawShareId) ? rawShareId[0] : rawShareId;
  if (!shareId || !SHARE_ID_REGEX.test(shareId)) {
    throw new AppError(400, 'Invalid share link identifier.', 'INVALID_SHARE_ID');
  }

  const pool = getPool();
  const [rows] = await pool.query<SharedProgramJoinRow[]>(
    `SELECT
       sp.share_id,
       sp.program_id,
       sp.is_active,
       sp.revoked_at,
       sp.expires_at,
       p.title,
       p.language,
       p.source_code,
       p.stdin,
       p.is_public,
       p.created_at AS program_created_at,
       p.updated_at AS program_updated_at,
       u.name AS author_name
     FROM shared_programs sp
     INNER JOIN programs p ON p.id = sp.program_id
     INNER JOIN users u ON u.id = p.user_id
     WHERE sp.share_id = ?
     LIMIT 1`,
    [shareId]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'Shared program not found.', 'SHARED_NOT_FOUND');
  }

  const row = rows[0];
  if (!row.is_active || row.revoked_at !== null) {
    throw new AppError(404, 'This share link has been revoked.', 'SHARE_REVOKED');
  }

  if (row.expires_at !== null && new Date(row.expires_at).getTime() <= Date.now()) {
    throw new AppError(404, 'This share link has expired.', 'SHARE_EXPIRED');
  }

  if (!row.is_public) {
    throw new AppError(403, 'This program is private.', 'PROGRAM_PRIVATE');
  }

  return {
    shareId: String(row.share_id),
    programId: Number(row.program_id),
    title: String(row.title),
    language: row.language,
    sourceCode: String(row.source_code),
    stdin: row.stdin ?? '',
    authorName: String(row.author_name),
    readOnly: true,
    createdAt: new Date(row.program_created_at),
    updatedAt: new Date(row.program_updated_at),
    expiresAt: row.expires_at ? new Date(row.expires_at) : null,
  };
}
