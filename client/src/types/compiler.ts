export type LanguageId = 'c' | 'cpp' | 'java' | 'python' | 'csharp';

export type EditorThemeId = 'codespace-dark' | 'vs-dark' | 'hc-black' | 'vs';

export type ConsoleTabId = 'output' | 'compile' | 'input';

export interface LanguageConfig {
  id: LanguageId;
  label: string;
  monacoLanguage: string;
  fileName: string;
  extension: string;
  compilerLabel: string;
  template: string;
}

export interface ApiLanguageInfo {
  id: string;
  name: string;
  judge0Id: number;
}

export interface ExecuteCodeRequest {
  sourceCode: string;
  language: LanguageId;
  stdin: string;
}

export type ExecutionCategory =
  | 'success'
  | 'compile-error'
  | 'runtime-error'
  | 'processing'
  | 'api-error';

export interface ExecutionResult {
  status: string;
  category: ExecutionCategory;
  stdout: string;
  stderr: string;
  compileOutput: string;
  message: string;
  timeSeconds?: string | null;
  memoryKb?: number | null;
  ranAt: string;
}

export interface ApiHealthStatus {
  online: boolean;
  service?: string;
  checkedAt: string;
}

export interface SavedSnippet {
  id: string;
  title: string;
  language: LanguageId;
  sourceCode: string;
  stdin: string;
  updatedAt: string;
}

