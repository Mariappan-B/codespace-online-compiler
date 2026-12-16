import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql, { type Pool } from 'mysql2/promise';
import { getDbConfig } from './connection.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, 'migrations');

export interface MigrationResult {
  applied: string[];
  skipped: string[];
}

/**
 * Ensures the target database exists and runs all pending versioned SQL migrations.
 */
export async function runMigrations(options: {
  database?: string;
  migrationsDir?: string;
  pool?: Pool;
} = {}): Promise<MigrationResult> {
  const config = getDbConfig();
  const targetDb = options.database || config.database;
  const migrationsDir = options.migrationsDir || DEFAULT_MIGRATIONS_DIR;

  if (!/^[a-zA-Z0-9_]+$/.test(targetDb)) {
    throw new Error(`Invalid database name: ${targetDb}`);
  }

  let ownPool: Pool | null = null;
  let pool = options.pool;

  if (!pool) {
    const bootstrapConn = await mysql.createConnection({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
    });
    try {
      await bootstrapConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${targetDb}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
    } finally {
      await bootstrapConn.end();
    }

    ownPool = mysql.createPool({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      database: targetDb,
      multipleStatements: true,
    });
    pool = ownPool;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(255) NOT NULL PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const [rows] = await pool.query<mysql.RowDataPacket[]>('SELECT version FROM schema_migrations');
    const appliedSet = new Set(rows.map((row) => String(row.version)));

    const entries = await fs.readdir(migrationsDir, { withFileTypes: true });
    const migrationFiles = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));

    const applied: string[] = [];
    const skipped: string[] = [];

    for (const file of migrationFiles) {
      if (appliedSet.has(file)) {
        skipped.push(file);
        continue;
      }

      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        // Split statements safely if multipleStatements is disabled on an injected pool
        const statements = sql
          .split(/;\s*(?:\r?\n|$)/)
          .map((stmt) => stmt.trim())
          .filter(Boolean);
        for (const stmt of statements) {
          await conn.query(stmt);
        }
        await conn.query('INSERT INTO schema_migrations (version) VALUES (?)', [file]);
        await conn.commit();
        applied.push(file);
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }

    return { applied, skipped };
  } finally {
    if (ownPool) {
      await ownPool.end();
    }
  }
}

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectExecution) {
  runMigrations()
    .then((result) => {
      console.log('Migrations completed:', JSON.stringify(result));
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
