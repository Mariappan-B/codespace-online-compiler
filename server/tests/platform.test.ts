import 'dotenv/config';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import mysql from 'mysql2/promise';
import { closePool, createDbPool, getDbConfig, setPool } from '../src/database/connection.js';
import { runMigrations } from '../src/database/migrate.js';
import { recordExecution } from '../src/modules/history/history.service.js';
import { app } from '../src/index.js';

const TEST_DB_NAME = process.env.TEST_DB_NAME || 'codespace_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-must-be-at-least-32-chars';

let server: http.Server | null = null;
let baseUrl = '';
let dbAvailable = false;

async function apiRequest(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; data: Record<string, any> }> {
  const headers: Record<string, string> = {};
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await response.json()) as Record<string, any>;
  return { status: response.status, data };
}

test.before(async () => {
  const cfg = getDbConfig();
  try {
    const adminConn = await mysql.createConnection({
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      password: cfg.password,
      connectTimeout: 3000,
    });
    try {
      await adminConn.query(`DROP DATABASE IF EXISTS \`${TEST_DB_NAME}\``);
    } finally {
      await adminConn.end();
    }

    await runMigrations({ database: TEST_DB_NAME });
    const testPool = createDbPool({ database: TEST_DB_NAME });
    setPool(testPool);
    dbAvailable = true;
  } catch (error) {
    console.warn('Skipping MySQL integration suite (database unavailable):', (error as Error).message);
    dbAvailable = false;
  }

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const address = server!.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await closePool();
  if (dbAvailable) {
    const cfg = getDbConfig();
    const adminConn = await mysql.createConnection({
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      password: cfg.password,
    });
    try {
      await adminConn.query(`DROP DATABASE IF EXISTS \`${TEST_DB_NAME}\``);
    } finally {
      await adminConn.end();
    }
  }
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server!.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

test('existing compiler health and languages endpoints remain operational', async () => {
  const health = await apiRequest('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');

  const languages = await apiRequest('/api/languages');
  assert.equal(languages.status, 200);
  assert.ok(Array.isArray(languages.data));
  assert.equal(languages.data.length, 5);
});

test('full user platform lifecycle: auth, programs, execution history, and sharing', async (t) => {
  if (!dbAvailable) {
    t.skip('MySQL test database is not reachable in this environment');
    return;
  }

  // 1. Registration & validation
  const badEmail = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: { name: 'Alice', email: 'invalid-email', password: 'Password123!' },
  });
  assert.equal(badEmail.status, 400);

  const regAlice = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: { name: 'Alice', email: 'alice@codespace.dev', password: 'Password123!' },
  });
  assert.equal(regAlice.status, 201);
  assert.ok(regAlice.data.token);
  assert.equal(regAlice.data.user.email, 'alice@codespace.dev');
  assert.equal('password_hash' in regAlice.data.user, false);
  assert.equal('passwordHash' in regAlice.data.user, false);

  const dupEmail = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: { name: 'Alice Two', email: 'ALICE@codespace.dev', password: 'Password123!' },
  });
  assert.equal(dupEmail.status, 409);

  const regBob = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: { name: 'Bob', email: 'bob@codespace.dev', password: 'Password123!' },
  });
  assert.equal(regBob.status, 201);
  const bobToken = regBob.data.token as string;

  // 2. Login & /me
  const badLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@codespace.dev', password: 'WrongPassword' },
  });
  assert.equal(badLogin.status, 401);

  const loginAlice = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@codespace.dev', password: 'Password123!' },
  });
  assert.equal(loginAlice.status, 200);
  const aliceToken = loginAlice.data.token as string;

  const meUnauth = await apiRequest('/api/auth/me');
  assert.equal(meUnauth.status, 401);

  const meAlice = await apiRequest('/api/auth/me', { token: aliceToken });
  assert.equal(meAlice.status, 200);
  assert.equal(meAlice.data.user.email, 'alice@codespace.dev');
  assert.equal('password_hash' in meAlice.data.user, false);

  // 3. Saved programs CRUD + ownership enforcement
  const createProg = await apiRequest('/api/programs', {
    method: 'POST',
    token: aliceToken,
    body: {
      title: 'Hello Python',
      language: 'python',
      sourceCode: "print('hello')",
      stdin: '42',
    },
  });
  assert.equal(createProg.status, 201);
  assert.equal(createProg.data.program.isPublic, false);
  const programId = createProg.data.program.id as number;

  const listAlice = await apiRequest('/api/programs', { token: aliceToken });
  assert.equal(listAlice.status, 200);
  assert.equal(listAlice.data.programs.length, 1);

  const bobReadAliceProg = await apiRequest(`/api/programs/${programId}`, { token: bobToken });
  assert.equal(bobReadAliceProg.status, 403);

  const bobUpdateAliceProg = await apiRequest(`/api/programs/${programId}`, {
    method: 'PUT',
    token: bobToken,
    body: { title: 'Hacked' },
  });
  assert.equal(bobUpdateAliceProg.status, 403);

  const updateAliceProg = await apiRequest(`/api/programs/${programId}`, {
    method: 'PUT',
    token: aliceToken,
    body: { title: 'Hello Python Updated', sourceCode: "print('updated')" },
  });
  assert.equal(updateAliceProg.status, 200);
  assert.equal(updateAliceProg.data.program.title, 'Hello Python Updated');

  // 4. Execution history
  const savedHistory = await recordExecution({
    userId: meAlice.data.user.id,
    programId,
    language: 'python',
    status: 'Accepted',
    executionTimeMs: 18.5,
    memoryKb: 4096,
  });
  const unsavedHistory = await recordExecution({
    userId: meAlice.data.user.id,
    programId: null,
    language: 'cpp',
    status: 'Compilation Error',
    executionTimeMs: null,
    memoryKb: null,
  });

  const historyList = await apiRequest('/api/history', { token: aliceToken });
  assert.equal(historyList.status, 200);
  assert.equal(historyList.data.history.length, 2);

  const historyEntry = await apiRequest(`/api/history/${savedHistory.id}`, { token: aliceToken });
  assert.equal(historyEntry.status, 200);
  assert.equal(historyEntry.data.entry.programId, programId);

  const bobHistoryEntry = await apiRequest(`/api/history/${unsavedHistory.id}`, { token: bobToken });
  assert.equal(bobHistoryEntry.status, 403);

  // 5. Program sharing & revocation
  const bobShareAttempt = await apiRequest(`/api/programs/${programId}/share`, {
    method: 'POST',
    token: bobToken,
  });
  assert.equal(bobShareAttempt.status, 403);

  const shareCreate = await apiRequest(`/api/programs/${programId}/share`, {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(shareCreate.status, 201);
  const shareId = shareCreate.data.share.shareId as string;

  const sharedPublicView = await apiRequest(`/api/shared/${shareId}`);
  assert.equal(sharedPublicView.status, 200);
  assert.equal(sharedPublicView.data.program.readOnly, true);
  assert.equal(sharedPublicView.data.program.title, 'Hello Python Updated');
  assert.equal(sharedPublicView.data.program.authorName, 'Alice');
  assert.equal('email' in sharedPublicView.data.program, false);

  // Making program private via PUT revokes sharing
  const makePrivate = await apiRequest(`/api/programs/${programId}`, {
    method: 'PUT',
    token: aliceToken,
    body: { isPublic: false },
  });
  assert.equal(makePrivate.status, 200);
  const afterPrivate = await apiRequest(`/api/shared/${shareId}`);
  assert.equal(afterPrivate.status, 404);

  // Re-share and revoke explicitly via DELETE /share
  const reshare = await apiRequest(`/api/programs/${programId}/share`, {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(reshare.status, 201);
  const shareId2 = reshare.data.share.shareId as string;
  assert.notEqual(shareId2, shareId);

  const revoke = await apiRequest(`/api/programs/${programId}/share`, {
    method: 'DELETE',
    token: aliceToken,
  });
  assert.equal(revoke.status, 200);

  const afterRevoke = await apiRequest(`/api/shared/${shareId2}`);
  assert.equal(afterRevoke.status, 404);

  // Delete program
  const bobDelete = await apiRequest(`/api/programs/${programId}`, {
    method: 'DELETE',
    token: bobToken,
  });
  assert.equal(bobDelete.status, 403);

  const aliceDelete = await apiRequest(`/api/programs/${programId}`, {
    method: 'DELETE',
    token: aliceToken,
  });
  assert.equal(aliceDelete.status, 200);

  const afterDelete = await apiRequest(`/api/programs/${programId}`, { token: aliceToken });
  assert.equal(afterDelete.status, 404);

  // 6. Logout revokes JWT
  const logout = await apiRequest('/api/auth/logout', {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(logout.status, 200);

  const meAfterLogout = await apiRequest('/api/auth/me', { token: aliceToken });
  assert.equal(meAfterLogout.status, 401);
});
