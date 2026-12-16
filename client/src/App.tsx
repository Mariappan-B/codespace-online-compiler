import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircleHelp, Code2, Keyboard } from 'lucide-react';
import { CodeEditor } from './components/Editor/CodeEditor';
import { OutputPanel } from './components/OutputPanel/OutputPanel';
import { ShortcutsModal } from './components/ShortcutsModal/ShortcutsModal';
import { SnippetsModal } from './components/SnippetsModal/SnippetsModal';
import { Toolbar } from './components/Toolbar/Toolbar';
import { LANGUAGES, getLanguageConfig } from './constants/languages';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useResizableSplit } from './hooks/useResizableSplit';
import { useWorkspacePreferences } from './hooks/useWorkspacePreferences';
import { checkHealth, CompilerApiError, executeCode } from './services/compilerApi';
import { snippetStorage } from './services/snippetStorage';
import type {
  ApiHealthStatus,
  ConsoleTabId,
  ExecutionResult,
  LanguageId,
  SavedSnippet,
} from './types/compiler';

export default function App() {
  const {
    language,
    theme,
    fontSize,
    stdin,
    sourceCode,
    setLanguage,
    setTheme,
    increaseFontSize,
    decreaseFontSize,
    setSourceCode,
    setStdin,
    resetCurrentTemplate,
    loadCodeIntoWorkspace,
  } = useWorkspacePreferences();

  const {
    containerRef,
    consoleHeight,
    isDragging,
    handlePointerDown,
    handleKeyDown,
    resetSplit,
  } = useResizableSplit();

  const [result, setResult] = useState<ExecutionResult | null>(null);
  const [running, setRunning] = useState(false);
  const [activeTab, setActiveTab] = useState<ConsoleTabId>('output');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSnippetsOpen, setIsSnippetsOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [snippets, setSnippets] = useState<SavedSnippet[]>([]);
  const [health, setHealth] = useState<ApiHealthStatus | null>(null);

  const runAbortRef = useRef<AbortController | null>(null);
  const selectedLanguageConfig = useMemo(() => getLanguageConfig(language), [language]);

  useEffect(() => {
    const controller = new AbortController();
    void checkHealth(controller.signal).then(setHealth);
    void snippetStorage.list().then(setSnippets);

    return () => {
      controller.abort();
      runAbortRef.current?.abort();
    };
  }, []);

  const handleLanguageChange = useCallback(
    (nextLanguage: LanguageId) => {
      setLanguage(nextLanguage);
      setResult(null);
    },
    [setLanguage],
  );

  const handleReset = useCallback(() => {
    resetCurrentTemplate();
    setResult(null);
  }, [resetCurrentTemplate]);

  const handleClearOutput = useCallback(() => {
    setResult(null);
  }, []);

  const handleCancelRun = useCallback(() => {
    runAbortRef.current?.abort();
    runAbortRef.current = null;
    setRunning(false);
  }, []);

  const handleRunCode = useCallback(async () => {
    if (running) return;
    if (!sourceCode.trim()) {
      setActiveTab('output');
      setResult({
        status: 'Validation Error',
        category: 'api-error',
        stdout: '',
        stderr: '',
        compileOutput: '',
        message: 'Source code cannot be empty.',
        ranAt: new Date().toISOString(),
      });
      return;
    }

    runAbortRef.current?.abort();
    const controller = new AbortController();
    runAbortRef.current = controller;

    setRunning(true);
    setResult(null);
    if (activeTab === 'input') {
      setActiveTab('output');
    }

    try {
      const response = await executeCode(
        { language, sourceCode, stdin },
        controller.signal,
      );
      setResult(response);
      setActiveTab(response.compileOutput && !response.stdout ? 'compile' : 'output');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }

      const message =
        error instanceof CompilerApiError
          ? error.details
            ? `${error.message}\n\n${error.details}`
            : error.message
          : error instanceof Error
            ? error.message
            : 'Unable to execute code.';

      setResult({
        status: 'Error',
        category: 'api-error',
        stdout: '',
        stderr: '',
        compileOutput: '',
        message,
        ranAt: new Date().toISOString(),
      });
      setActiveTab('output');
    } finally {
      if (runAbortRef.current === controller) {
        runAbortRef.current = null;
      }
      setRunning(false);
    }
  }, [activeTab, language, running, sourceCode, stdin]);

  const handleSaveSnippet = useCallback(
    async (title: string) => {
      await snippetStorage.save({
        title,
        language,
        sourceCode,
        stdin,
      });
      setSnippets(await snippetStorage.list());
    },
    [language, sourceCode, stdin],
  );

  const handleDeleteSnippet = useCallback(async (id: string) => {
    await snippetStorage.remove(id);
    setSnippets(await snippetStorage.list());
  }, []);

  const handleLoadSnippet = useCallback(
    (snippet: SavedSnippet) => {
      loadCodeIntoWorkspace(snippet.language, snippet.sourceCode, snippet.stdin);
      setResult(null);
    },
    [loadCodeIntoWorkspace],
  );

  const handleImportLocalFile = useCallback(
    (detectedLanguage: LanguageId, content: string) => {
      loadCodeIntoWorkspace(detectedLanguage, content);
      setResult(null);
    },
    [loadCodeIntoWorkspace],
  );

  const shortcutHandlers = useMemo(
    () => ({
      onRun: () => void handleRunCode(),
      onSave: () => setIsSnippetsOpen(true),
      onClearOutput: handleClearOutput,
      onToggleFullscreen: () => setIsFullscreen((prev) => !prev),
      onExitFullscreenOrModal: () => {
        if (isShortcutsOpen) {
          setIsShortcutsOpen(false);
        } else if (isSnippetsOpen) {
          setIsSnippetsOpen(false);
        } else if (isFullscreen) {
          setIsFullscreen(false);
        }
      },
      onIncreaseFontSize: increaseFontSize,
      onDecreaseFontSize: decreaseFontSize,
    }),
    [
      decreaseFontSize,
      handleClearOutput,
      handleRunCode,
      increaseFontSize,
      isFullscreen,
      isShortcutsOpen,
      isSnippetsOpen,
    ],
  );

  useKeyboardShortcuts(shortcutHandlers);

  return (
    <div className={isFullscreen ? 'app-shell fullscreen-mode' : 'app-shell'}>
      {!isFullscreen && (
        <header className="topbar">
          <a className="brand" href="#top">
            <span className="brand-icon">
              <Code2 size={18} />
            </span>
            <span>CodeSpace</span>
            <span className="brand-tag">IDE</span>
          </a>

          <div className="topbar-right">
            <span
              className="api-status"
              title={
                health === null
                  ? 'Checking compiler API status...'
                  : health.online
                    ? 'Compiler API reachable'
                    : 'Compiler API offline — start backend on port 5000'
              }
            >
              <span
                className={
                  health === null
                    ? 'status-dot pending'
                    : health.online
                      ? 'status-dot online'
                      : 'status-dot offline'
                }
              />
              <span className="api-status-label">
                {health === null
                  ? 'Checking API...'
                  : health.online
                    ? 'API Connected'
                    : 'API Offline'}
              </span>
            </span>

            <button
              type="button"
              className="topbar-button"
              onClick={() => setIsShortcutsOpen(true)}
              title="Keyboard shortcuts & help"
            >
              <Keyboard size={15} />
              <span className="topbar-button-label">Shortcuts</span>
            </button>

            <button
              type="button"
              className="icon-button"
              onClick={() => setIsShortcutsOpen(true)}
              title="Workspace help"
              aria-label="Workspace help"
            >
              <CircleHelp size={18} />
            </button>
          </div>
        </header>
      )}

      <main className="workspace">
        <Toolbar
          languages={LANGUAGES}
          selectedLanguage={language}
          compilerLabel={selectedLanguageConfig.compilerLabel}
          theme={theme}
          fontSize={fontSize}
          running={running}
          savedCount={snippets.length}
          onLanguageChange={handleLanguageChange}
          onThemeChange={setTheme}
          onIncreaseFontSize={increaseFontSize}
          onDecreaseFontSize={decreaseFontSize}
          onReset={handleReset}
          onRun={() => void handleRunCode()}
          onCancelRun={handleCancelRun}
          onOpenSnippets={() => setIsSnippetsOpen(true)}
        />

        <div
          ref={containerRef}
          className={isDragging ? 'ide-split-container dragging' : 'ide-split-container'}
        >
          <CodeEditor
            language={selectedLanguageConfig}
            sourceCode={sourceCode}
            theme={theme}
            fontSize={fontSize}
            isFullscreen={isFullscreen}
            onChange={setSourceCode}
            onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
            onRunShortcut={() => void handleRunCode()}
            onSaveShortcut={() => setIsSnippetsOpen(true)}
          />

          {!isFullscreen && (
            <>
              <div
                className="split-resizer"
                role="separator"
                aria-orientation="horizontal"
                aria-label="Resize editor and console panels"
                tabIndex={0}
                onPointerDown={handlePointerDown}
                onKeyDown={handleKeyDown}
                onDoubleClick={resetSplit}
                title="Drag to resize · Double-click to reset"
              >
                <span className="split-resizer-grip" aria-hidden="true" />
              </div>

              <OutputPanel
                activeTab={activeTab}
                running={running}
                result={result}
                stdin={stdin}
                height={consoleHeight}
                onTabChange={setActiveTab}
                onStdinChange={setStdin}
                onClearOutput={handleClearOutput}
              />
            </>
          )}
        </div>
      </main>

      <SnippetsModal
        isOpen={isSnippetsOpen}
        currentLanguage={selectedLanguageConfig}
        sourceCode={sourceCode}
        stdin={stdin}
        snippets={snippets}
        onClose={() => setIsSnippetsOpen(false)}
        onSaveSnippet={handleSaveSnippet}
        onLoadSnippet={handleLoadSnippet}
        onDeleteSnippet={handleDeleteSnippet}
        onImportLocalFile={handleImportLocalFile}
      />

      <ShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />
    </div>
  );
}
