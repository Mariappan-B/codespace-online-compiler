import { AppError } from './errors.js';

export const SUPPORTED_LANGUAGES = ['c', 'cpp', 'java', 'python', 'csharp'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parsePositiveIntId(rawValue: string | string[] | undefined, fieldName = 'id'): number {
  const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;
  if (!value || !/^\d+$/.test(value)) {
    throw new AppError(400, `Invalid ${fieldName}.`, 'INVALID_ID');
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new AppError(400, `Invalid ${fieldName}.`, 'INVALID_ID');
  }
  return parsed;
}

export function requireNonEmptyString(
  value: unknown,
  fieldName: string,
  options: { minLength?: number; maxLength?: number; trim?: boolean } = {}
): string {
  if (typeof value !== 'string') {
    throw new AppError(400, `${fieldName} must be a string.`, 'VALIDATION_ERROR');
  }
  const normalized = options.trim === false ? value : value.trim();
  const minLength = options.minLength ?? 1;
  if (normalized.length < minLength) {
    throw new AppError(400, `${fieldName} must be at least ${minLength} character(s).`, 'VALIDATION_ERROR');
  }
  if (options.maxLength !== undefined && normalized.length > options.maxLength) {
    throw new AppError(400, `${fieldName} must not exceed ${options.maxLength} characters.`, 'VALIDATION_ERROR');
  }
  return normalized;
}

export function validateEmail(value: unknown): string {
  const email = requireNonEmptyString(value, 'Email', { maxLength: 255 }).toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    throw new AppError(400, 'Please provide a valid email address.', 'INVALID_EMAIL');
  }
  return email;
}

export function validatePassword(value: unknown): string {
  const password = requireNonEmptyString(value, 'Password', { minLength: 8, maxLength: 128, trim: false });
  return password;
}

export function validateLanguage(value: unknown): SupportedLanguage {
  if (typeof value !== 'string' || !(SUPPORTED_LANGUAGES as readonly string[]).includes(value)) {
    throw new AppError(
      400,
      `Language must be one of: ${SUPPORTED_LANGUAGES.join(', ')}.`,
      'INVALID_LANGUAGE'
    );
  }
  return value as SupportedLanguage;
}

export function validatePagination(query: Record<string, unknown>): { limit: number; offset: number } {
  const rawLimit = query.limit;
  const rawOffset = query.offset;

  let limit = 20;
  let offset = 0;

  if (rawLimit !== undefined) {
    const parsedLimit = Number(rawLimit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      throw new AppError(400, 'limit must be an integer between 1 and 100.', 'VALIDATION_ERROR');
    }
    limit = parsedLimit;
  }

  if (rawOffset !== undefined) {
    const parsedOffset = Number(rawOffset);
    if (!Number.isInteger(parsedOffset) || parsedOffset < 0) {
      throw new AppError(400, 'offset must be a non-negative integer.', 'VALIDATION_ERROR');
    }
    offset = parsedOffset;
  }

  return { limit, offset };
}
