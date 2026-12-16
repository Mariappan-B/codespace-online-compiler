import type { Monaco } from '@monaco-editor/react';
import type { EditorThemeId } from '../types/compiler';

export interface EditorThemeOption {
  id: EditorThemeId;
  label: string;
}

export const EDITOR_THEMES: EditorThemeOption[] = [
  { id: 'codespace-dark', label: 'CodeSpace Dark' },
  { id: 'vs-dark', label: 'VS Code Dark' },
  { id: 'hc-black', label: 'High Contrast' },
  { id: 'vs', label: 'Classic Light' },
];

export const MIN_FONT_SIZE = 12;
export const MAX_FONT_SIZE = 24;
export const DEFAULT_FONT_SIZE = 14;

/**
 * Registers CodeSpace's custom Monaco theme aligned with the dark IDE shell.
 */
export function registerEditorThemes(monaco: Monaco): void {
  monaco.editor.defineTheme('codespace-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '6b7a90', fontStyle: 'italic' },
      { token: 'keyword', foreground: '67d4b1' },
      { token: 'string', foreground: 'e6c07b' },
      { token: 'number', foreground: 'd19a66' },
      { token: 'type', foreground: '61afef' },
    ],
    colors: {
      'editor.background': '#11161f',
      'editor.foreground': '#e2e8f0',
      'editor.lineHighlightBackground': '#1a2230',
      'editorLineNumber.foreground': '#4f5d73',
      'editorLineNumber.activeForeground': '#9eb0c9',
      'editor.selectionBackground': '#26435e',
      'editorCursor.foreground': '#45c99a',
      'editorIndentGuide.background1': '#1e2736',
      'editorIndentGuide.activeBackground1': '#314056',
    },
  });
}

