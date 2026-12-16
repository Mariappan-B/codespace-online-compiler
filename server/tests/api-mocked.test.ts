import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { closePool, setPool } from '../src/database/connection.js';
import { recordExecution } from '../src/modules/history/history.service.js';
import { app } from '../src/index.js';
import { createMockPool } from './mock-pool.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-must-be-at-least-32-chars';

let server: http.Server | null = null;
let baseUrl = '';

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
  setPool(createMockPool());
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
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server!.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

test('mocked-DB API suite: auth, programs, history, sharing, and security checks', async () => {
  // Auth: register, duplicate check, login, me
  const invalidReg = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: { name: 'A', email: 'bad', password: '123' },
  });
  assert.equal(invalidReg.status, 400);

  const regAlice = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: { name: 'Alice', email: 'Alice@CodeSpace.dev', password: 'Password123!' },
  });
  assert.equal(regAlice.status, 201);
  assert.equal(regAlice.data.user.email, 'alice@codespace.dev');
  assert.equal('password_hash' in regAlice.data.user, false);

  const dupReg = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: { name: 'Alice', email: 'alice@codespace.dev', password: 'Password123!' },
  });
  assert.equal(dupReg.status, 409);

  const regBob = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: { name: 'Bob', email: 'bob@codespace.dev', password: 'Password123!' },
  });
  assert.equal(regBob.status, 201);
  const bobToken = regBob.data.token as string;

  const badLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@codespace.dev', password: 'WrongPassword!' },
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
  assert.equal(meAlice.data.user.id, regAlice.data.user.id);

  // Programs CRUD + owner-only access
  const createProg = await apiRequest('/api/programs', {
    method: 'POST',
    token: aliceToken,
    body: { title: 'Factorial', language: 'python', sourceCode: 'print(120)', stdin: '' },
  });
  assert.equal(createProg.status, 201);
  assert.equal(createProg.data.program.isPublic, false);
  const programId = createProg.data.program.id as number;

  const bobRead = await apiRequest(`/api/programs/${programId}`, { token: bobToken });
  assert.equal(bobRead.status, 403);

  const listAlice = await apiRequest('/api/programs?language=python', { token: aliceToken });
  assert.equal(listAlice.status, 200);
  assert.equal(listAlice.data.programs.length, 1);
  assert.equal(listAlice.data.pagination.total, 1);

  const updateProg = await apiRequest(`/api/programs/${programId}`, {
    method: 'PUT',
    token: aliceToken,
    body: { title: 'Factorial v2', sourceCode: 'print(720)' },
  });
  assert.equal(updateProg.status, 200);
  assert.equal(updateProg.data.program.title, 'Factorial v2');

  // Execution history
  const savedRun = await recordExecution({
    userId: meAlice.data.user.id,
    programId,
    language: 'python',
    status: 'Accepted',
    executionTimeMs: 12.4,
    memoryKb: 3200,
  });
  const unsavedRun = await recordExecution({
    userId: meAlice.data.user.id,
    programId: null,
    language: 'c',
    status: 'Runtime Error',
    executionTimeMs: 4.1,
    memoryKb: 1024,
  });

  const historyList = await apiRequest('/api/history', { token: aliceToken });
  assert.equal(historyList.status, 200);
  assert.equal(historyList.data.history.length, 2);

  const historyById = await apiRequest(`/api/history/${savedRun.id}`, { token: aliceToken });
  assert.equal(historyById.status, 200);
  assert.equal(historyById.data.entry.status, 'Accepted');

  const bobHistory = await apiRequest(`/api/history/${unsavedRun.id}`, { token: bobToken });
  assert.equal(bobHistory.status, 403);

  // Sharing + revocation + private protection
  const bobShare = await apiRequest(`/api/programs/${programId}/share`, {
    method: 'POST',
    token: bobToken,
  });
  assert.equal(bobShare.status, 403);

  const shareRes = await apiRequest(`/api/programs/${programId}/share`, {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(shareRes.status, 201);
  const shareId = shareRes.data.share.shareId as string;

  const publicView = await apiRequest(`/api/shared/${shareId}`);
  assert.equal(publicView.status, 200);
  assert.equal(publicView.data.program.readOnly, true);
  assert.equal(publicView.data.program.authorName, 'Alice');
  assert.equal('email' in publicView.data.program, false);

  const invalidShare = await apiRequest('/api/shared/bad!');
  assert.equal(invalidShare.status, 400);

  const revokeShare = await apiRequest(`/api/programs/${programId}/share`, {
    method: 'DELETE',
    token: aliceToken,
  });
  assert.equal(revokeShare.status, 200);

  const revokedView = await apiRequest(`/api/shared/${shareId}`);
  assert.equal(revokedView.status, 404);

  // Delete program & verify history programId becomes null
  const delProg = await apiRequest(`/api/programs/${programId}`, {
    method: 'DELETE',
    token: aliceToken,
  });
  assert.equal(delProg.status, 200);

  const historyAfterDelete = await apiRequest(`/api/history/${savedRun.id}`, { token: aliceToken });
  assert.equal(historyAfterDelete.status, 200);
  assert.equal(historyAfterDelete.data.entry.programId, null);

  // Logout invalidates token
  const logout = await apiRequest('/api/auth/logout', { method: 'POST', token: aliceToken });
  assert.equal(logout.status, 200);

  const meAfterLogout = await apiRequest('/api/auth/me', { token: aliceToken });
  assert.equal(meAfterLogout.status, 401);
});
