import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

interface MockUser {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  created_at: Date;
  updated_at: Date;
}

interface MockProgram {
  id: number;
  user_id: number;
  title: string;
  language: string;
  source_code: string;
  stdin: string | null;
  is_public: number;
  created_at: Date;
  updated_at: Date;
}

interface MockHistory {
  id: number;
  user_id: number;
  program_id: number | null;
  language: string;
  status: string;
  execution_time_ms: number | null;
  memory_kb: number | null;
  executed_at: Date;
}

interface MockSharedProgram {
  id: number;
  program_id: number;
  share_id: string;
  created_by: number;
  is_active: number;
  expires_at: Date | null;
  revoked_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface MockRevokedToken {
  jti: string;
  user_id: number;
  expires_at: Date;
  revoked_at: Date;
}

function mysqlDupError(message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = 'ER_DUP_ENTRY';
  return err;
}

/**
 * In-memory MySQL Pool test double supporting the exact parameterized SQL statements
 * used by CodeSpace platform services so HTTP routes can be tested without a live MySQL server.
 */
export function createMockPool(): Pool {
  let nextUserId = 1;
  let nextProgramId = 1;
  let nextHistoryId = 1;
  let nextShareRowId = 1;

  const users: MockUser[] = [];
  const programs: MockProgram[] = [];
  const history: MockHistory[] = [];
  const sharedPrograms: MockSharedProgram[] = [];
  const revokedTokens: MockRevokedToken[] = [];

  async function executeQuery(sqlRaw: string, params: unknown[] = []): Promise<[unknown, unknown]> {
    const sql = sqlRaw.replace(/\s+/g, ' ').trim();

    if (sql === 'SELECT 1') {
      return [[{ 1: 1 }], []];
    }

    // Users
    if (sql.startsWith('INSERT INTO users (name, email, password_hash)')) {
      const [name, email, passwordHash] = params as [string, string, string];
      if (users.some((u) => u.email === email)) {
        throw mysqlDupError('Duplicate entry for email');
      }
      const now = new Date();
      const user: MockUser = {
        id: nextUserId++,
        name,
        email,
        password_hash: passwordHash,
        created_at: now,
        updated_at: now,
      };
      users.push(user);
      return [{ insertId: user.id, affectedRows: 1 } as ResultSetHeader, []];
    }

    if (sql === 'SELECT id, name, email, created_at, updated_at FROM users WHERE id = ? LIMIT 1') {
      const [id] = params as [number];
      const row = users.find((u) => u.id === Number(id));
      return [row ? [row] : [], []];
    }

    if (sql === 'SELECT id, name, email FROM users WHERE id = ? LIMIT 1') {
      const [id] = params as [number];
      const row = users.find((u) => u.id === Number(id));
      return [row ? [{ id: row.id, name: row.name, email: row.email }] : [], []];
    }

    if (sql === 'SELECT id, name, email, password_hash, created_at, updated_at FROM users WHERE email = ? LIMIT 1') {
      const [email] = params as [string];
      const row = users.find((u) => u.email === email);
      return [row ? [row] : [], []];
    }

    // Revoked tokens
    if (sql === 'SELECT jti FROM revoked_tokens WHERE jti = ? LIMIT 1') {
      const [jti] = params as [string];
      const row = revokedTokens.find((t) => t.jti === jti);
      return [row ? [{ jti: row.jti }] : [], []];
    }

    if (sql.startsWith('INSERT IGNORE INTO revoked_tokens')) {
      const [jti, userId, expiresAt] = params as [string, number, Date];
      if (!revokedTokens.some((t) => t.jti === jti)) {
        revokedTokens.push({ jti, user_id: userId, expires_at: expiresAt, revoked_at: new Date() });
      }
      return [{ affectedRows: 1 } as ResultSetHeader, []];
    }

    if (sql === 'DELETE FROM revoked_tokens WHERE expires_at < UTC_TIMESTAMP()') {
      const now = Date.now();
      for (let i = revokedTokens.length - 1; i >= 0; i--) {
        if (revokedTokens[i].expires_at.getTime() < now) {
          revokedTokens.splice(i, 1);
        }
      }
      return [{ affectedRows: 0 } as ResultSetHeader, []];
    }

    // Programs
    if (sql.startsWith('INSERT INTO programs (user_id, title, language, source_code, stdin, is_public)')) {
      const [userId, title, language, sourceCode, stdin, isPublic] = params as [
        number,
        string,
        string,
        string,
        string,
        number
      ];
      const now = new Date();
      const prog: MockProgram = {
        id: nextProgramId++,
        user_id: Number(userId),
        title,
        language,
        source_code: sourceCode,
        stdin,
        is_public: Number(isPublic),
        created_at: now,
        updated_at: now,
      };
      programs.push(prog);
      return [{ insertId: prog.id, affectedRows: 1 } as ResultSetHeader, []];
    }

    if (
      sql ===
      'SELECT id, user_id, title, language, source_code, stdin, is_public, created_at, updated_at FROM programs WHERE id = ? LIMIT 1'
    ) {
      const [id] = params as [number];
      const row = programs.find((p) => p.id === Number(id));
      return [row ? [row] : [], []];
    }

    if (sql === 'SELECT id, user_id FROM programs WHERE id = ? LIMIT 1') {
      const [id] = params as [number];
      const row = programs.find((p) => p.id === Number(id));
      return [row ? [{ id: row.id, user_id: row.user_id }] : [], []];
    }

    if (sql.startsWith('SELECT COUNT(*) AS total FROM programs WHERE ')) {
      const hasLang = sql.includes('language = ?');
      const userId = Number(params[0]);
      const lang = hasLang ? String(params[1]) : null;
      const filtered = programs.filter((p) => p.user_id === userId && (!lang || p.language === lang));
      return [[{ total: filtered.length }], []];
    }

    if (sql.startsWith('SELECT id, user_id, title, language, source_code, stdin, is_public, created_at, updated_at FROM programs WHERE ')) {
      const hasLang = sql.includes('language = ?');
      const userId = Number(params[0]);
      const lang = hasLang ? String(params[1]) : null;
      const limit = Number(params[hasLang ? 2 : 1]);
      const offset = Number(params[hasLang ? 3 : 2]);
      const filtered = programs
        .filter((p) => p.user_id === userId && (!lang || p.language === lang))
        .sort((a, b) => b.updated_at.getTime() - a.updated_at.getTime() || b.id - a.id)
        .slice(offset, offset + limit);
      return [filtered, []];
    }

    if (sql === 'UPDATE programs SET is_public = 1 WHERE id = ? AND user_id = ?') {
      const [id, userId] = params as [number, number];
      const row = programs.find((p) => p.id === Number(id) && p.user_id === Number(userId));
      if (row) {
        row.is_public = 1;
        row.updated_at = new Date();
      }
      return [{ affectedRows: row ? 1 : 0 } as ResultSetHeader, []];
    }

    if (sql === 'UPDATE programs SET is_public = 0 WHERE id = ? AND user_id = ?') {
      const [id, userId] = params as [number, number];
      const row = programs.find((p) => p.id === Number(id) && p.user_id === Number(userId));
      if (row) {
        row.is_public = 0;
        row.updated_at = new Date();
      }
      return [{ affectedRows: row ? 1 : 0 } as ResultSetHeader, []];
    }

    if (sql.startsWith('UPDATE programs SET ')) {
      const setClause = sql.slice('UPDATE programs SET '.length, sql.indexOf(' WHERE '));
      const columns = setClause.split(',').map((part) => part.trim().split(' = ')[0]);
      const id = Number(params[columns.length]);
      const userId = Number(params[columns.length + 1]);
      const row = programs.find((p) => p.id === id && p.user_id === userId);
      if (row) {
        columns.forEach((col, idx) => {
          (row as unknown as Record<string, unknown>)[col] = params[idx];
        });
        row.updated_at = new Date();
      }
      return [{ affectedRows: row ? 1 : 0 } as ResultSetHeader, []];
    }

    if (sql === 'DELETE FROM programs WHERE id = ? AND user_id = ?') {
      const [id, userId] = params as [number, number];
      const idx = programs.findIndex((p) => p.id === Number(id) && p.user_id === Number(userId));
      if (idx !== -1) {
        programs.splice(idx, 1);
        for (let i = sharedPrograms.length - 1; i >= 0; i--) {
          if (sharedPrograms[i].program_id === Number(id)) sharedPrograms.splice(i, 1);
        }
        for (const h of history) {
          if (h.program_id === Number(id)) h.program_id = null;
        }
        return [{ affectedRows: 1 } as ResultSetHeader, []];
      }
      return [{ affectedRows: 0 } as ResultSetHeader, []];
    }

    // Execution history
    if (sql.startsWith('INSERT INTO execution_history (user_id, program_id, language, status, execution_time_ms, memory_kb)')) {
      const [userId, programId, language, status, executionTimeMs, memoryKb] = params as [
        number,
        number | null,
        string,
        string,
        number | null,
        number | null
      ];
      const entry: MockHistory = {
        id: nextHistoryId++,
        user_id: Number(userId),
        program_id: programId !== null ? Number(programId) : null,
        language,
        status,
        execution_time_ms: executionTimeMs,
        memory_kb: memoryKb,
        executed_at: new Date(),
      };
      history.push(entry);
      return [{ insertId: entry.id, affectedRows: 1 } as ResultSetHeader, []];
    }

    if (
      sql ===
      'SELECT id, user_id, program_id, language, status, execution_time_ms, memory_kb, executed_at FROM execution_history WHERE id = ? LIMIT 1'
    ) {
      const [id] = params as [number];
      const row = history.find((h) => h.id === Number(id));
      return [row ? [row] : [], []];
    }

    if (sql.startsWith('SELECT COUNT(*) AS total FROM execution_history WHERE ')) {
      const hasLang = sql.includes('language = ?');
      const hasProg = sql.includes('program_id = ?');
      let pIdx = 0;
      const userId = Number(params[pIdx++]);
      const lang = hasLang ? String(params[pIdx++]) : null;
      const progId = hasProg ? Number(params[pIdx++]) : null;
      const filtered = history.filter(
        (h) => h.user_id === userId && (!lang || h.language === lang) && (progId === null || h.program_id === progId)
      );
      return [[{ total: filtered.length }], []];
    }

    if (sql.startsWith('SELECT id, user_id, program_id, language, status, execution_time_ms, memory_kb, executed_at FROM execution_history WHERE ')) {
      const hasLang = sql.includes('language = ?');
      const hasProg = sql.includes('program_id = ?');
      let pIdx = 0;
      const userId = Number(params[pIdx++]);
      const lang = hasLang ? String(params[pIdx++]) : null;
      const progId = hasProg ? Number(params[pIdx++]) : null;
      const limit = Number(params[pIdx++]);
      const offset = Number(params[pIdx++]);
      const filtered = history
        .filter(
          (h) => h.user_id === userId && (!lang || h.language === lang) && (progId === null || h.program_id === progId)
        )
        .sort((a, b) => b.executed_at.getTime() - a.executed_at.getTime() || b.id - a.id)
        .slice(offset, offset + limit);
      return [filtered, []];
    }

    // Sharing
    if (sql.startsWith('UPDATE shared_programs SET is_active = 0')) {
      const [programId] = params as [number];
      const now = new Date();
      for (const s of sharedPrograms) {
        if (s.program_id === Number(programId) && s.is_active === 1) {
          s.is_active = 0;
          s.revoked_at = s.revoked_at ?? now;
          s.updated_at = now;
        }
      }
      return [{ affectedRows: 1 } as ResultSetHeader, []];
    }

    if (sql.startsWith('INSERT INTO shared_programs (program_id, share_id, created_by, is_active, expires_at)')) {
      const [programId, shareId, createdBy, expiresAt] = params as [number, string, number, Date | null];
      if (sharedPrograms.some((s) => s.share_id === shareId)) {
        throw mysqlDupError('Duplicate share_id');
      }
      const now = new Date();
      const row: MockSharedProgram = {
        id: nextShareRowId++,
        program_id: Number(programId),
        share_id: shareId,
        created_by: Number(createdBy),
        is_active: 1,
        expires_at: expiresAt,
        revoked_at: null,
        created_at: now,
        updated_at: now,
      };
      sharedPrograms.push(row);
      return [{ insertId: row.id, affectedRows: 1 } as ResultSetHeader, []];
    }

    if (sql === 'SELECT share_id, program_id, is_active, expires_at, created_at FROM shared_programs WHERE id = ? LIMIT 1') {
      const [id] = params as [number];
      const row = sharedPrograms.find((s) => s.id === Number(id));
      return [row ? [row] : [], []];
    }

    if (sql.includes('FROM shared_programs sp INNER JOIN programs p')) {
      const [shareId] = params as [string];
      const sp = sharedPrograms.find((s) => s.share_id === shareId);
      if (!sp) return [[], []];
      const p = programs.find((prog) => prog.id === sp.program_id);
      if (!p) return [[], []];
      const u = users.find((user) => user.id === p.user_id);
      if (!u) return [[], []];
      return [
        [
          {
            share_id: sp.share_id,
            program_id: sp.program_id,
            is_active: sp.is_active,
            revoked_at: sp.revoked_at,
            expires_at: sp.expires_at,
            title: p.title,
            language: p.language,
            source_code: p.source_code,
            stdin: p.stdin,
            is_public: p.is_public,
            program_created_at: p.created_at,
            program_updated_at: p.updated_at,
            author_name: u.name,
          } as RowDataPacket,
        ],
        [],
      ];
    }

    throw new Error(`MockPool: unhandled SQL query: ${sql}`);
  }

  const fakeConn = {
    query: (sql: string, params?: unknown[]) => executeQuery(sql, params),
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
  } as unknown as PoolConnection;

  const fakePool = {
    query: (sql: string, params?: unknown[]) => executeQuery(sql, params),
    getConnection: async () => fakeConn,
    end: async () => {},
  } as unknown as Pool;

  return fakePool;
}
