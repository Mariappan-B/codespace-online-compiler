import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  Cpu,
  Eraser,
  FileInput,
  Terminal,
} from 'lucide-react';
import type { ConsoleTabId, ExecutionResult } from '../../types/compiler';
import { InputPanel } from '../InputPanel/InputPanel';

interface OutputPanelProps {
  activeTab: ConsoleTabId;
  running: boolean;
  result: ExecutionResult | null;
  stdin: string;
  height: number;
  onTabChange: (tab: ConsoleTabId) => void;
  onStdinChange: (stdin: string) => void;
  onClearOutput: () => void;
}

function formatMemory(memoryKb: number | null | undefined): string {
  if (memoryKb === null || memoryKb === undefined) return '--';
  if (memoryKb >= 1024) {
    return `${(memoryKb / 1024).toFixed(2)} MB`;
  }
  return `${Math.round(memoryKb)} KB`;
}

function formatTime(timeSeconds: string | null | undefined): string {
  if (!timeSeconds) return '--';
  return `${timeSeconds} s`;
}

export function OutputPanel({
  activeTab,
  running,
  result,
  stdin,
  height,
  onTabChange,
  onStdinChange,
  onClearOutput,
}: OutputPanelProps) {
  const [copiedOutput, setCopiedOutput] = useState(false);

  const hasCompileError = Boolean(result?.compileOutput);
  const hasRuntimeError = Boolean(result?.stderr || (result?.category === 'api-error' && result?.message));

  const statusTone = running
    ? 'running'
    : result
      ? result.category
      : 'idle';

  const statusLabel = running ? 'Running...' : result ? result.status : 'Ready';

  const copyableText =
    activeTab === 'compile'
      ? result?.compileOutput ?? ''
      : [result?.stdout, result?.stderr, result?.message].filter(Boolean).join('\n');

  async function handleCopyOutput() {
    if (!copyableText) return;
    try {
      await navigator.clipboard.writeText(copyableText);
      setCopiedOutput(true);
      window.setTimeout(() => setCopiedOutput(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  }

  return (
    <section
      className="console-panel"
      style={{ height: `${height}px` }}
      aria-label="Execution console and standard input"
    >
      <div className="console-header">
        <div className="console-tabs" role="tablist" aria-label="Console views">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'output'}
            className={activeTab === 'output' ? 'console-tab active' : 'console-tab'}
            onClick={() => onTabChange('output')}
          >
            <Terminal size={14} />
            <span>Output</span>
            {hasRuntimeError && <span className="tab-dot error" aria-label="Error present" />}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'compile'}
            className={activeTab === 'compile' ? 'console-tab active' : 'console-tab'}
            onClick={() => onTabChange('compile')}
          >
            <AlertTriangle size={14} />
            <span>Compilation Errors</span>
            {hasCompileError && (
              <span className="tab-dot warning" aria-label="Compilation errors present" />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'input'}
            className={activeTab === 'input' ? 'console-tab active' : 'console-tab'}
            onClick={() => onTabChange('input')}
          >
            <FileInput size={14} />
            <span>Input (stdin)</span>
            {stdin.length > 0 && <span className="tab-dot active-input" aria-label="Has stdin" />}
          </button>
        </div>

        <div className="console-meta">
          <div className="execution-metrics" aria-label="Execution metrics">
            <span className="metric-item" title="Execution time">
              <Clock size={12} />
              <span>{formatTime(result?.timeSeconds)}</span>
            </span>
            <span className="metric-item" title="Memory usage">
              <Cpu size={12} />
              <span>{formatMemory(result?.memoryKb)}</span>
            </span>
          </div>

          <span className={`result-status ${statusTone}`} role="status">
            {statusLabel}
          </span>

          {activeTab !== 'input' && copyableText && (
            <button
              type="button"
              className="mini-action-button"
              onClick={handleCopyOutput}
              title="Copy current console output"
            >
              {copiedOutput ? <Check size={12} /> : <Copy size={12} />}
              <span>{copiedOutput ? 'Copied' : 'Copy'}</span>
            </button>
          )}

          {result && (
            <button
              type="button"
              className="mini-action-button"
              onClick={onClearOutput}
              title="Clear output (Alt+L)"
            >
              <Eraser size={12} />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      <div className="console-body">
        {activeTab === 'input' && (
          <InputPanel stdin={stdin} onChange={onStdinChange} />
        )}

        {activeTab === 'compile' && (
          <div className="console-scroll" role="tabpanel">
            {running ? (
              <p className="console-placeholder">Compiling and running your program...</p>
            ) : result?.compileOutput ? (
              <div className="error-block">
                <div className="error-block-title">Compiler Diagnostics</div>
                <pre className="output-pre error-text">{result.compileOutput}</pre>
              </div>
            ) : (
              <p className="console-placeholder">
                No compilation errors. Compiler diagnostics will appear here when a build fails.
              </p>
            )}
          </div>
        )}

        {activeTab === 'output' && (
          <div className="console-scroll" role="tabpanel">
            {running ? (
              <p className="console-placeholder">Executing program on compiler service...</p>
            ) : !result ? (
              <p className="console-placeholder">
                Program output will appear here.
                {'\n'}
                Select a language, write your code, provide optional stdin, and click Run (Ctrl+Enter).
              </p>
            ) : (
              <div className="output-blocks">
                {result.stdout && (
                  <pre className="output-pre">{result.stdout}</pre>
                )}

                {result.stderr && (
                  <div className="error-block">
                    <div className="error-block-title">Standard Error (stderr)</div>
                    <pre className="output-pre error-text">{result.stderr}</pre>
                  </div>
                )}

                {result.message && (
                  <div className="error-block">
                    <div className="error-block-title">
                      {result.category === 'api-error' ? 'API / Service Error' : 'Status Message'}
                    </div>
                    <pre className="output-pre error-text">{result.message}</pre>
                  </div>
                )}

                {!result.stdout && !result.stderr && !result.message && (
                  <p className="console-placeholder">
                    {result.compileOutput
                      ? 'Compilation failed. Open the "Compilation Errors" tab to inspect compiler diagnostics.'
                      : 'Program finished with no output.'}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

