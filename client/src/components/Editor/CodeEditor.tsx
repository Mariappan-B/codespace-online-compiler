import { useCallback, useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import type { Monaco } from '@monaco-editor/react';
import type * as MonacoEditor from 'monaco-editor';
import { Check, Copy, Maximize2, Minimize2 } from 'lucide-react';
import { registerEditorThemes } from '../../constants/themes';
import type { EditorThemeId, LanguageConfig } from '../../types/compiler';

interface CodeEditorProps {
  language: LanguageConfig;
  sourceCode: string;
  theme: EditorThemeId;
  fontSize: number;
  isFullscreen: boolean;
  onChange: (value: string) => void;
  onToggleFullscreen: () => void;
  onRunShortcut: () => void;
  onSaveShortcut: () => void;
}

export function CodeEditor({
  language,
  sourceCode,
  theme,
  fontSize,
  isFullscreen,
  onChange,
  onToggleFullscreen,
  onRunShortcut,
  onSaveShortcut,
}: CodeEditorProps) {
  const [copied, setCopied] = useState(false);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const runRef = useRef(onRunShortcut);
  const saveRef = useRef(onSaveShortcut);

  useEffect(() => {
    runRef.current = onRunShortcut;
  }, [onRunShortcut]);

  useEffect(() => {
    saveRef.current = onSaveShortcut;
  }, [onSaveShortcut]);

  const handleBeforeMount = useCallback((monaco: Monaco) => {
    registerEditorThemes(monaco);
  }, []);

  const handleMount = useCallback(
    (editor: MonacoEditor.editor.IStandaloneCodeEditor, monaco: Monaco) => {
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
        runRef.current();
      });
      editor.addCommand(monaco.KeyCode.F9, () => {
        runRef.current();
      });
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
        saveRef.current();
      });

      editor.onDidChangeCursorPosition((event) => {
        setCursor({
          line: event.position.lineNumber,
          column: event.position.column,
        });
      });
    },
    [],
  );

  async function handleCopySource() {
    try {
      await navigator.clipboard.writeText(sourceCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in non-secure contexts.
    }
  }

  return (
    <section
      className={isFullscreen ? 'editor-section fullscreen' : 'editor-section'}
      aria-label="Code editor"
    >
      <div className="editor-heading">
        <div className="editor-file-info">
          <span className="file-dot" aria-hidden="true" />
          <span className="editor-filename">{language.fileName}</span>
          <span className="editor-hint">
            {language.label} · UTF-8
          </span>
        </div>

        <div className="editor-heading-actions">
          <span className="cursor-indicator" title="Cursor position">
            Ln {cursor.line}, Col {cursor.column}
          </span>
          <button
            type="button"
            className="mini-action-button"
            onClick={handleCopySource}
            title="Copy source code"
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            className="mini-action-button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit full screen (F11 / Esc)' : 'Full-screen editor (F11)'}
            aria-pressed={isFullscreen}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            <span>{isFullscreen ? 'Exit' : 'Expand'}</span>
          </button>
        </div>
      </div>

      <div className="editor-panel">
        <Editor
          height="100%"
          language={language.monacoLanguage}
          theme={theme}
          value={sourceCode}
          beforeMount={handleBeforeMount}
          onMount={handleMount}
          onChange={(value) => onChange(value ?? '')}
          options={{
            minimap: { enabled: false },
            fontSize,
            fontFamily: "'JetBrains Mono', Consolas, 'Courier New', monospace",
            padding: { top: 14, bottom: 14 },
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 4,
            wordWrap: 'on',
            lineNumbersMinChars: 3,
            renderLineHighlight: 'all',
            smoothScrolling: true,
            bracketPairColorization: { enabled: true },
          }}
        />
      </div>
    </section>
  );
}

