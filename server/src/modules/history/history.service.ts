import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getPool } from '../../database/connection.js';
import { AppError } from '../../utils/errors.js';
import {
  parsePositiveIntId,
  requireNonEmptyString,
  validateLanguage,
  type SupportedLanguage,
} from '../../utils/validation.js';

export interface ExecutionHistoryRecord {
  id: number;
  userId: number;
  programId: number | null;
  language: SupportedLanguage;
  status: string;
  executionTimeMs: number | null;
  memoryKb: number | null;
  executedAt: Date;
}

interface HistoryRow extends RowDataPacket {
  id: number;
  user_id: number;
  program_id: number | null;
  language: SupportedLanguage;
  status: string;
  execution_time_ms: string | number | null;
  memory_kb: number | null;
  executed_at: Date;
}

function toHistoryRecord(row: HistoryRow): ExecutionHistoryRecord {
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    programId: row.program_id !== null ? Number(row.program_id) : null,
    language: row.language,
    status: String(row.status),
    executionTimeMs: row.execution_time_ms !== null ? Number(row.execution_time_ms) : null,
    memoryKb: row.memory_kb !== null ? Number(row.memory_kb) : null,
    executedAt: new Date(row.executed_at),
  };
}

/**
 * Persists an execution-history record. Designed for integration with the compiler engine.
 */
export async function recordExecution(input: {
  userId: number;
  programId?: number | null;
  language: unknown;
  status: unknown;
  executionTimeMs?: number | null;
  memoryKb?: number | null;
}): Promise<ExecutionHistoryRecord> {
  const language = validateLanguage(input.language);
  const status = requireNonEmptyString(input.status, 'Execution status', { minLength: 1, maxLength: 64 });

  let executionTimeMs: number | null = null;
  if (input.executionTimeMs !== undefined && input.executionTimeMs !== null) {
    if (typeof input.executionTimeMs !== 'number' || !Number.isFinite(input.executionTimeMs) || input.executionTimeMs < 0) {
      throw new AppError(400, 'executionTimeMs must be a non-negative number.', 'VALIDATION_ERROR');
    }
    executionTimeMs = Number(input.executionTimeMs.toFixed(3));
  }

  let memoryKb: number | null = null;
  if (input.memoryKb !== undefined && input.memoryKb !== null) {
    if (!Number.isInteger(input.memoryKb) || input.memoryKb < 0) {
      throw new AppError(400, 'memoryKb must be a non-negative integer.', 'VALIDATION_ERROR');
    }
    memoryKb = input.memoryKb;
  }

  const pool = getPool();
  let programId: number | null = null;
  if (input.programId !== undefined && input.programId !== null) {
    const [programRows] = await pool.query<RowDataPacket[]>(
      'SELECT id, user_id FROM programs WHERE id = ? LIMIT 1',
      [input.programId]
    );
    if (programRows.length === 0) {
      throw new AppError(404, 'Referenced program not found.', 'PROGRAM_NOT_FOUND');
    }
    if (Number(programRows[0].user_id) !== input.userId) {
      throw new AppError(403, 'Cannot associate history with another user program.', 'FORBIDDEN');
    }
    programId = Number(programRows[0].id);
  }

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO execution_history (user_id, program_id, language, status, execution_time_ms, memory_kb)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [input.userId, programId, language, status, executionTimeMs, memoryKb]
  );

  const [rows] = await pool.query<HistoryRow[]>(
    `SELECT id, user_id, program_id, language, status, execution_time_ms, memory_kb, executed_at
     FROM execution_history
     WHERE id = ?
     LIMIT 1`,
    [result.insertId]
  );

  return toHistoryRecord(rows[0]);
}

export async function listExecutionHistory(params: {
  userId: number;
  language?: unknown;
  programId?: string;
  limit: number;
  offset: number;
}): Promise<{ history: ExecutionHistoryRecord[]; total: number }> {
  const conditions: string[] = ['user_id = ?'];
  const values: Array<string | number> = [params.userId];

  if (params.language !== undefined) {
    conditions.push('language = ?');
    values.push(validateLanguage(params.language));
  }

  if (params.programId !== undefined) {
    const parsedProgramId = parsePositiveIntId(params.programId, 'programId');
    conditions.push('program_id = ?');
    values.push(parsedProgramId);
  }

  const whereClause = conditions.join(' AND ');
  const pool = getPool();

  const [countRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM execution_history WHERE ${whereClause}`,
    values
  );
  const total = Number(countRows[0]?.total ?? 0);

  const [rows] = await pool.query<HistoryRow[]>(
    `SELECT id, user_id, program_id, language, status, execution_time_ms, memory_kb, executed_at
     FROM execution_history
     WHERE ${whereClause}
     ORDER BY executed_at DESC, id DESC
     LIMIT ? OFFSET ?`,
    [...values, params.limit, params.offset]
  );

  return {
    history: rows.map(toHistoryRecord),
    total,
  };
}

export async function getExecutionHistoryById(historyId: number, userId: number): Promise<ExecutionHistoryRecord> {
  const pool = getPool();
  const [rows] = await pool.query<HistoryRow[]>(
    `SELECT id, user_id, program_id, language, status, execution_time_ms, memory_kb, executed_at
     FROM execution_history
     WHERE id = ?
     LIMIT 1`,
    [historyId]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'Execution history record not found.', 'HISTORY_NOT_FOUND');
  }

  const row = rows[0];
  if (Number(row.user_id) !== userId) {
    throw new AppError(403, 'You do not have permission to access this history record.', 'FORBIDDEN');
  }

  return toHistoryRecord(row);
}
