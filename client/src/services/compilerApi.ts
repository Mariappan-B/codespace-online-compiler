import type {
  ApiHealthStatus,
  ApiLanguageInfo,
  ExecuteCodeRequest,
  ExecutionCategory,
  ExecutionResult,
} from '../types/compiler';

interface RawExecuteResponse {
  status?: string | { description?: string };
  stdout?: string | null;
  stderr?: string | null;
  compileOutput?: string | null;
  compile_output?: string | null;
  message?: string | null;
  details?: string | null;
  time?: string | number | null;
  executionTime?: string | number | null;
  memory?: number | string | null;
  memoryUsage?: number | string | null;
}

export class CompilerApiError extends Error {
  readonly statusCode?: number;
  readonly details?: string;

  constructor(message: string, statusCode?: number, details?: string) {
    super(message);
    this.name = 'CompilerApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

function classifyExecution(
  statusText: string,
  compileOutput: string,
  stderr: string,
  httpStatus: number,
): ExecutionCategory {
  const normalized = statusText.toLowerCase();

  if (httpStatus === 202 || normalized === 'processing' || normalized === 'in queue') {
    return 'processing';
  }
  if (compileOutput || normalized.includes('compilation error')) {
    return 'compile-error';
  }
  if (
    stderr ||
    normalized.includes('runtime error') ||
    normalized.includes('time limit') ||
    normalized.includes('memory limit') ||
    normalized.includes('internal error') ||
    normalized.includes('exec format')
  ) {
    return 'runtime-error';
  }
  return 'success';
}

function parseTimeSeconds(raw: RawExecuteResponse): string | null {
  const candidate = raw.time ?? raw.executionTime;
  if (candidate === null || candidate === undefined || candidate === '') {
    return null;
  }
  return String(candidate);
}

function parseMemoryKb(raw: RawExecuteResponse): number | null {
  const candidate = raw.memory ?? raw.memoryUsage;
  if (candidate === null || candidate === undefined || candidate === '') {
    return null;
  }
  const numeric = Number(candidate);
  return Number.isFinite(numeric) ? numeric : null;
}

async function parseJsonSafely<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function checkHealth(signal?: AbortSignal): Promise<ApiHealthStatus> {
  try {
    const response = await fetch('/api/health', { signal });
    if (!response.ok) {
      return { online: false, checkedAt: new Date().toISOString() };
    }
    const data = await parseJsonSafely<{ status?: string; service?: string }>(response);
    return {
      online: data?.status === 'ok',
      service: data?.service,
      checkedAt: new Date().toISOString(),
    };
  } catch {
    return { online: false, checkedAt: new Date().toISOString() };
  }
}

export async function fetchLanguages(signal?: AbortSignal): Promise<ApiLanguageInfo[]> {
  const response = await fetch('/api/languages', { signal });
  if (!response.ok) {
    throw new CompilerApiError('Failed to load language definitions.', response.status);
  }
  const data = await parseJsonSafely<ApiLanguageInfo[]>(response);
  return Array.isArray(data) ? data : [];
}

export async function executeCode(
  payload: ExecuteCodeRequest,
  signal?: AbortSignal,
): Promise<ExecutionResult> {
  let response: Response;
  try {
    response = await fetch('/api/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new CompilerApiError(
      'Unable to reach the compiler server. Verify the backend is running on port 5000.',
    );
  }

  const data = await parseJsonSafely<RawExecuteResponse>(response);

  if (!response.ok && response.status !== 202) {
    const fallbackMessage =
      response.status === 429
        ? 'Rate limit exceeded. Wait a moment before running again.'
        : `Execution failed with HTTP ${response.status}.`;
    throw new CompilerApiError(
      data?.message || fallbackMessage,
      response.status,
      data?.details ?? undefined,
    );
  }

  const statusText =
    typeof data?.status === 'string'
      ? data.status
      : data?.status?.description || (response.status === 202 ? 'Processing' : 'Finished');

  const stdout = data?.stdout ?? '';
  const stderr = data?.stderr ?? '';
  const compileOutput = data?.compileOutput ?? data?.compile_output ?? '';
  const message = data?.message ?? '';

  return {
    status: statusText,
    category: classifyExecution(statusText, compileOutput, stderr, response.status),
    stdout,
    stderr,
    compileOutput,
    message,
    timeSeconds: parseTimeSeconds(data ?? {}),
    memoryKb: parseMemoryKb(data ?? {}),
    ranAt: new Date().toISOString(),
  };
}

