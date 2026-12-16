import mysql, { type Pool, type PoolConnection, type PoolOptions } from 'mysql2/promise';

export interface DbConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  connectionLimit: number;
}

export function getDbConfig(): DbConfig {
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'codespace',
    connectionLimit: Math.max(1, Number(process.env.DB_CONNECTION_LIMIT || 10)),
  };
}

let poolInstance: Pool | null = null;

export function createDbPool(overrides: Partial<DbConfig> = {}): Pool {
  const cfg = { ...getDbConfig(), ...overrides };
  const options: PoolOptions = {
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    connectionLimit: cfg.connectionLimit,
    waitForConnections: true,
    queueLimit: 0,
    namedPlaceholders: false,
    multipleStatements: false,
  };
  return mysql.createPool(options);
}

export function getPool(): Pool {
  if (!poolInstance) {
    poolInstance = createDbPool();
  }
  return poolInstance;
}

export function setPool(pool: Pool): void {
  poolInstance = pool;
}

export async function closePool(): Promise<void> {
  if (poolInstance) {
    const current = poolInstance;
    poolInstance = null;
    await current.end();
  }
}

export async function withTransaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export async function checkDatabaseHealth(): Promise<boolean> {
  const pool = getPool();
  await pool.query('SELECT 1');
  return true;
}
