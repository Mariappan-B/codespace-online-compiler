import { Eraser } from 'lucide-react';

interface InputPanelProps {
  stdin: string;
  onChange: (value: string) => void;
}

export function InputPanel({ stdin, onChange }: InputPanelProps) {
  const lineCount = stdin ? stdin.split('\n').length : 0;

  return (
    <div className="input-panel">
      <div className="panel-subheader">
        <span className="panel-caption">
          Standard Input (stdin) — passed to your program when executed
        </span>
        <div className="panel-subheader-right">
          <span className="metric-muted">
            {lineCount} {lineCount === 1 ? 'line' : 'lines'} · {stdin.length} chars
          </span>
          {stdin.length > 0 && (
            <button
              type="button"
              className="mini-action-button"
              onClick={() => onChange('')}
              title="Clear stdin"
            >
              <Eraser size={12} />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      <textarea
        className="stdin-area"
        value={stdin}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Enter custom program input (stdin) here..."
        spellCheck={false}
        aria-label="Standard input"
      />
    </div>
  );
}

