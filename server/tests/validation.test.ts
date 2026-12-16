import test from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../src/utils/errors.js';
import {
  parsePositiveIntId,
  requireNonEmptyString,
  validateEmail,
  validateLanguage,
  validatePagination,
  validatePassword,
} from '../src/utils/validation.js';
import { extractBearerToken } from '../src/middleware/auth.middleware.js';

test('parsePositiveIntId accepts positive integers and rejects invalid values', () => {
  assert.equal(parsePositiveIntId('42'), 42);
  assert.throws(() => parsePositiveIntId('0'), AppError);
  assert.throws(() => parsePositiveIntId('-5'), AppError);
  assert.throws(() => parsePositiveIntId('abc'), AppError);
  assert.throws(() => parsePositiveIntId('1; DROP TABLE users;'), AppError);
});

test('validateEmail normalizes case and rejects invalid emails', () => {
  assert.equal(validateEmail('  Alice@Example.COM '), 'alice@example.com');
  assert.throws(() => validateEmail('not-an-email'), AppError);
  assert.throws(() => validateEmail(''), AppError);
  assert.throws(() => validateEmail(123), AppError);
});

test('validatePassword enforces minimum length without trimming whitespace', () => {
  assert.equal(validatePassword('Secret123!'), 'Secret123!');
  assert.throws(() => validatePassword('short'), AppError);
  assert.throws(() => validatePassword(null), AppError);
});

test('validateLanguage accepts supported languages only', () => {
  for (const lang of ['c', 'cpp', 'java', 'python', 'csharp']) {
    assert.equal(validateLanguage(lang), lang);
  }
  assert.throws(() => validateLanguage('ruby'), AppError);
  assert.throws(() => validateLanguage(''), AppError);
});

test('requireNonEmptyString trims and enforces length bounds', () => {
  assert.equal(requireNonEmptyString('  Hello  ', 'Title', { maxLength: 10 }), 'Hello');
  assert.throws(() => requireNonEmptyString('   ', 'Title'), AppError);
  assert.throws(() => requireNonEmptyString('123456', 'Title', { maxLength: 5 }), AppError);
});

test('validatePagination validates limit and offset bounds', () => {
  assert.deepEqual(validatePagination({}), { limit: 20, offset: 0 });
  assert.deepEqual(validatePagination({ limit: '50', offset: '10' }), { limit: 50, offset: 10 });
  assert.throws(() => validatePagination({ limit: '0' }), AppError);
  assert.throws(() => validatePagination({ limit: '101' }), AppError);
  assert.throws(() => validatePagination({ offset: '-1' }), AppError);
});

test('extractBearerToken parses Authorization Bearer headers safely', () => {
  assert.equal(
    extractBearerToken({ headers: { authorization: 'Bearer abc.def.ghi' } } as never),
    'abc.def.ghi'
  );
  assert.equal(extractBearerToken({ headers: { authorization: 'Basic xyz' } } as never), null);
  assert.equal(extractBearerToken({ headers: {} } as never), null);
});
