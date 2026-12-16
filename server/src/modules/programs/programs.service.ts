import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getPool, withTransaction } from '../../database/connection.js';
import { AppError } from '../../utils/errors.js';
import { requireNonEmptyString, validateLanguage, type SupportedLanguage } from '../../utils/validation.js';

const MAX_SOURCE_CODE_LENGTH = 50_000;
const MAX_STDIN_LENGTH = 10_000;

export interface ProgramRecord {
  id: number;
  userId: number;
  title: string;
  language: SupportedLanguage;
  sourceCode: string;
  stdin: string;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface ProgramRow extends RowDataPacket {
  id: number;
  user_id: number;
  title: string;
  language: SupportedLanguage;
  source_code: string;
  stdin: string | null;
  is_public: number;
  created_at: Date;
  updated_at: Date;
}

function toProgramRecord(row: ProgramRow): ProgramRecord {
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    title: String(row.title),
    language: row.language,
    sourceCode: String(row.source_code),
    stdin: row.stdin ?? '',
    isPublic: Boolean(row.is_public),
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

function validateStdin(stdin: unknown): string {
  if (stdin === undefined || stdin === null) {
    return '';
  }
  if (typeof stdin !== 'string') {
    throw new AppError(400, 'stdin must be a string.', 'VALIDATION_ERROR');
  }
  if (stdin.length > MAX_STDIN_LENGTH) {
    throw new AppError(413, `stdin must not exceed ${MAX_STDIN_LENGTH} characters.`, 'PAYLOAD_TOO_LARGE');
  }
  return stdin;
}

function validateIsPublic(value: unknown, defaultValue = false): boolean {
  if (value === undefined) {
    return defaultValue;
  }
  if (typeof value !== 'boolean') {
    throw new AppError(400, 'isPublic must be a boolean.', 'VALIDATION_ERROR');
  }
  return value;
}

function validateSourceCode(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(400, 'Source code cannot be empty.', 'VALIDATION_ERROR');
  }
  if (value.length > MAX_SOURCE_CODE_LENGTH) {
    throw new AppError(413, `Source code must not exceed ${MAX_SOURCE_CODE_LENGTH} characters.`, 'PAYLOAD_TOO_LARGE');
  }
  return value;
}

async function fetchOwnedProgramRow(programId: number, userId: number): Promise<ProgramRow> {
  const pool = getPool();
  const [rows] = await pool.query<ProgramRow[]>(
    `SELECT id, user_id, title, language, source_code, stdin, is_public, created_at, updated_at
     FROM programs
     WHERE id = ?
     LIMIT 1`,
    [programId]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'Program not found.', 'PROGRAM_NOT_FOUND');
  }

  const program = rows[0];
  if (Number(program.user_id) !== userId) {
    throw new AppError(403, 'You do not have permission to access this program.', 'FORBIDDEN');
  }

  return program;
}

export async function listProgramsForUser(params: {
  userId: number;
  language?: unknown;
  limit: number;
  offset: number;
}): Promise<{ programs: ProgramRecord[]; total: number }> {
  const conditions: string[] = ['user_id = ?'];
  const values: Array<string | number> = [params.userId];

  if (params.language !== undefined) {
    const lang = validateLanguage(params.language);
    conditions.push('language = ?');
    values.push(lang);
  }

  const whereClause = conditions.join(' AND ');
  const pool = getPool();

  const [countRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM programs WHERE ${whereClause}`,
    values
  );
  const total = Number(countRows[0]?.total ?? 0);

  const [rows] = await pool.query<ProgramRow[]>(
    `SELECT id, user_id, title, language, source_code, stdin, is_public, created_at, updated_at
     FROM programs
     WHERE ${whereClause}
     ORDER BY updated_at DESC, id DESC
     LIMIT ? OFFSET ?`,
    [...values, params.limit, params.offset]
  );

  return {
    programs: rows.map(toProgramRecord),
    total,
  };
}

export async function createProgram(params: {
  userId: number;
  title?: unknown;
  language?: unknown;
  sourceCode?: unknown;
  stdin?: unknown;
  isPublic?: unknown;
}): Promise<ProgramRecord> {
  const title = requireNonEmptyString(params.title, 'Title', { minLength: 1, maxLength: 150 });
  const language = validateLanguage(params.language);
  const sourceCode = validateSourceCode(params.sourceCode);
  const stdin = validateStdin(params.stdin);
  const isPublic = validateIsPublic(params.isPublic, false);

  const pool = getPool();
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO programs (user_id, title, language, source_code, stdin, is_public)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [params.userId, title, language, sourceCode, stdin, isPublic ? 1 : 0]
  );

  const created = await fetchOwnedProgramRow(result.insertId, params.userId);
  return toProgramRecord(created);
}

export async function getProgramByIdForOwner(programId: number, userId: number): Promise<ProgramRecord> {
  const row = await fetchOwnedProgramRow(programId, userId);
  return toProgramRecord(row);
}

export async function updateProgramForOwner(params: {
  programId: number;
  userId: number;
  title?: unknown;
  language?: unknown;
  sourceCode?: unknown;
  stdin?: unknown;
  isPublic?: unknown;
}): Promise<ProgramRecord> {
  await fetchOwnedProgramRow(params.programId, params.userId);

  const updates: string[] = [];
  const values: Array<string | number> = [];
  let revokingShare = false;

  if (params.title !== undefined) {
    updates.push('title = ?');
    values.push(requireNonEmptyString(params.title, 'Title', { minLength: 1, maxLength: 150 }));
  }

  if (params.language !== undefined) {
    updates.push('language = ?');
    values.push(validateLanguage(params.language));
  }

  if (params.sourceCode !== undefined) {
    updates.push('source_code = ?');
    values.push(validateSourceCode(params.sourceCode));
  }

  if (params.stdin !== undefined) {
    updates.push('stdin = ?');
    values.push(validateStdin(params.stdin));
  }

  if (params.isPublic !== undefined) {
    const isPublic = validateIsPublic(params.isPublic);
    updates.push('is_public = ?');
    values.push(isPublic ? 1 : 0);
    if (!isPublic) {
      revokingShare = true;
    }
  }

  if (updates.length === 0) {
    throw new AppError(400, 'Provide at least one field to update.', 'VALIDATION_ERROR');
  }

  await withTransaction(async (conn) => {
    await conn.query(
      `UPDATE programs SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`,
      [...values, params.programId, params.userId]
    );

    if (revokingShare) {
      await conn.query(
        `UPDATE shared_programs
         SET is_active = 0, revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
         WHERE program_id = ? AND is_active = 1`,
        [params.programId]
      );
    }
  });

  const updated = await fetchOwnedProgramRow(params.programId, params.userId);
  return toProgramRecord(updated);
}

export async function deleteProgramForOwner(programId: number, userId: number): Promise<void> {
  await fetchOwnedProgramRow(programId, userId);

  const pool = getPool();
  await pool.query('DELETE FROM programs WHERE id = ? AND user_id = ?', [programId, userId]);
}
