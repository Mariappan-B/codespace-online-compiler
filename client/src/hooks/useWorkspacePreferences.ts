import { useCallback, useEffect, useState } from 'react';
import { LANGUAGES, getLanguageConfig } from '../constants/languages';
import { DEFAULT_FONT_SIZE, MAX_FONT_SIZE, MIN_FONT_SIZE } from '../constants/themes';
import type { EditorThemeId, LanguageId } from '../types/compiler';

const PREFS_KEY = 'codespace.workspacePrefs.v1';

interface StoredPrefs {
  language: LanguageId;
  theme: EditorThemeId;
  fontSize: number;
  stdin: string;
  drafts: Partial<Record<LanguageId, string>>;
}

function buildDefaultDrafts(): Record<LanguageId, string> {
  return LANGUAGES.reduce(
    (acc, item) => {
      acc[item.id] = item.template;
      return acc;
    },
    {} as Record<LanguageId, string>,
  );
}

function loadPrefs(): StoredPrefs {
  const defaultDrafts = buildDefaultDrafts();
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) {
      return {
        language: 'python',
        theme: 'codespace-dark',
        fontSize: DEFAULT_FONT_SIZE,
        stdin: '',
        drafts: defaultDrafts,
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
    const validLanguages: LanguageId[] = ['c', 'cpp', 'java', 'python', 'csharp'];
    const validThemes: EditorThemeId[] = ['codespace-dark', 'vs-dark', 'hc-black', 'vs'];

    const language: LanguageId =
      parsed.language && validLanguages.includes(parsed.language) ? parsed.language : 'python';
    const theme: EditorThemeId =
      parsed.theme && validThemes.includes(parsed.theme) ? parsed.theme : 'codespace-dark';
    const fontSize =
      typeof parsed.fontSize === 'number'
        ? Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, parsed.fontSize))
        : DEFAULT_FONT_SIZE;

    return {
      language,
      theme,
      fontSize,
      stdin: typeof parsed.stdin === 'string' ? parsed.stdin : '',
      drafts: { ...defaultDrafts, ...(parsed.drafts ?? {}) },
    };
  } catch {
    return {
      language: 'python',
      theme: 'codespace-dark',
      fontSize: DEFAULT_FONT_SIZE,
      stdin: '',
      drafts: defaultDrafts,
    };
  }
}

export function useWorkspacePreferences() {
  const [prefs, setPrefs] = useState<StoredPrefs>(() => loadPrefs());

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors in restricted browsing modes.
    }
  }, [prefs]);

  const setLanguage = useCallback((language: LanguageId) => {
    setPrefs((prev) => ({ ...prev, language }));
  }, []);

  const setTheme = useCallback((theme: EditorThemeId) => {
    setPrefs((prev) => ({ ...prev, theme }));
  }, []);

  const setFontSize = useCallback((nextSize: number) => {
    const clamped = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, nextSize));
    setPrefs((prev) => ({ ...prev, fontSize: clamped }));
  }, []);

  const increaseFontSize = useCallback(() => {
    setPrefs((prev) => ({
      ...prev,
      fontSize: Math.min(MAX_FONT_SIZE, prev.fontSize + 1),
    }));
  }, []);

  const decreaseFontSize = useCallback(() => {
    setPrefs((prev) => ({
      ...prev,
      fontSize: Math.max(MIN_FONT_SIZE, prev.fontSize - 1),
    }));
  }, []);

  const setSourceCode = useCallback((code: string) => {
    setPrefs((prev) => ({
      ...prev,
      drafts: {
        ...prev.drafts,
        [prev.language]: code,
      },
    }));
  }, []);

  const setStdin = useCallback((stdin: string) => {
    setPrefs((prev) => ({ ...prev, stdin }));
  }, []);

  const resetCurrentTemplate = useCallback(() => {
    setPrefs((prev) => ({
      ...prev,
      drafts: {
        ...prev.drafts,
        [prev.language]: getLanguageConfig(prev.language).template,
      },
    }));
  }, []);

  const loadCodeIntoWorkspace = useCallback(
    (language: LanguageId, sourceCode: string, stdin?: string) => {
      setPrefs((prev) => ({
        ...prev,
        language,
        stdin: stdin !== undefined ? stdin : prev.stdin,
        drafts: {
          ...prev.drafts,
          [language]: sourceCode,
        },
      }));
    },
    [],
  );

  const sourceCode =
    prefs.drafts[prefs.language] ?? getLanguageConfig(prefs.language).template;

  return {
    language: prefs.language,
    theme: prefs.theme,
    fontSize: prefs.fontSize,
    stdin: prefs.stdin,
    sourceCode,
    setLanguage,
    setTheme,
    setFontSize,
    increaseFontSize,
    decreaseFontSize,
    setSourceCode,
    setStdin,
    resetCurrentTemplate,
    loadCodeIntoWorkspace,
  };
}

