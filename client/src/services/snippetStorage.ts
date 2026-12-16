import type { LanguageId, SavedSnippet } from '../types/compiler';

const STORAGE_KEY = 'codespace.savedSnippets.v1';

function readAllFromStorage(): SavedSnippet[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedSnippet[]) : [];
  } catch {
    return [];
  }
}

function writeAllToStorage(snippets: SavedSnippet[]): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snippets));
}

export interface SaveSnippetInput {
  id?: string;
  title: string;
  language: LanguageId;
  sourceCode: string;
  stdin: string;
}

/**
 * Local snippet storage service designed behind an async interface
 * so it can later be replaced by platform database APIs.
 */
export const snippetStorage = {
  async list(): Promise<SavedSnippet[]> {
    return readAllFromStorage().sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  },

  async save(input: SaveSnippetInput): Promise<SavedSnippet> {
    const existing = readAllFromStorage();
    const now = new Date().toISOString();
    const trimmedTitle = input.title.trim() || `Untitled (${input.language.toUpperCase()})`;

    const id =
      input.id ??
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `snippet-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

    const record: SavedSnippet = {
      id,
      title: trimmedTitle,
      language: input.language,
      sourceCode: input.sourceCode,
      stdin: input.stdin,
      updatedAt: now,
    };

    const next = [record, ...existing.filter((item) => item.id !== id)];
    writeAllToStorage(next);
    return record;
  },

  async remove(id: string): Promise<void> {
    const existing = readAllFromStorage();
    writeAllToStorage(existing.filter((item) => item.id !== id));
  },
};

