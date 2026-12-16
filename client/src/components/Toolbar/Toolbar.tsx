import {
  ChevronDown,
  FolderOpen,
  Minus,
  Palette,
  Play,
  Plus,
  RotateCcw,
  Square,
} from 'lucide-react';
import { EDITOR_THEMES, MAX_FONT_SIZE, MIN_FONT_SIZE } from '../../constants/themes';
import type { EditorThemeId, LanguageConfig, LanguageId } from '../../types/compiler';
import { LanguageSelector } from '../LanguageSelector/LanguageSelector';

interface ToolbarProps {
  languages: LanguageConfig[];
  selectedLanguage: LanguageId;
  compilerLabel: string;
  theme: EditorThemeId;
  fontSize: number;
  running: boolean;
  savedCount: number;
  onLanguageChange: (language: LanguageId) => void;
  onThemeChange: (theme: EditorThemeId) => void;
  onIncreaseFontSize: () => void;
  onDecreaseFontSize: () => void;
  onReset: () => void;
  onRun: () => void;
  onCancelRun: () => void;
  onOpenSnippets: () => void;
}

export function Toolbar({
  languages,
  selectedLanguage,
  compilerLabel,
  theme,
  fontSize,
  running,
  savedCount,
  onLanguageChange,
  onThemeChange,
  onIncreaseFontSize,
  onDecreaseFontSize,
  onReset,
  onRun,
  onCancelRun,
  onOpenSnippets,
}: ToolbarProps) {
  return (
    <div className="toolbar" role="toolbar" aria-label="Compiler workspace controls">
      <div className="toolbar-left">
        <LanguageSelector
          languages={languages}
          selectedLanguage={selectedLanguage}
          compilerLabel={compilerLabel}
          onChange={onLanguageChange}
        />

        <div className="toolbar-divider" aria-hidden="true" />

        <div className="theme-picker-wrap">
          <Palette size={14} className="control-icon" aria-hidden="true" />
          <label htmlFor="theme-select" className="sr-only">
            Editor Theme
          </label>
          <div className="select-wrap compact">
            <select
              id="theme-select"
              value={theme}
              onChange={(event) => onThemeChange(event.target.value as EditorThemeId)}
              title="Editor color theme"
            >
              {EDITOR_THEMES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <ChevronDown size={13} aria-hidden="true" />
          </div>
        </div>

        <div className="font-size-controls" role="group" aria-label="Editor font size">
          <button
            type="button"
            className="icon-control-button"
            onClick={onDecreaseFontSize}
            disabled={fontSize <= MIN_FONT_SIZE}
            title="Decrease font size (Ctrl+-)"
            aria-label="Decrease font size"
          >
            <Minus size={13} />
          </button>
          <span className="font-size-value" title="Current font size">
            {fontSize}px
          </span>
          <button
            type="button"
            className="icon-control-button"
            onClick={onIncreaseFontSize}
            disabled={fontSize >= MAX_FONT_SIZE}
            title="Increase font size (Ctrl+=)"
            aria-label="Increase font size"
          >
            <Plus size={13} />
          </button>
        </div>
      </div>

      <div className="toolbar-actions">
        <button
          type="button"
          className="secondary-button"
          onClick={onOpenSnippets}
          title="Save or load snippets (Ctrl+S)"
        >
          <FolderOpen size={14} />
          <span>Save / Load</span>
          {savedCount > 0 && <span className="count-pill">{savedCount}</span>}
        </button>

        <button
          type="button"
          className="secondary-button"
          onClick={onReset}
          title="Reset editor to default language template"
        >
          <RotateCcw size={14} />
          <span>Reset</span>
        </button>

        {running ? (
          <button
            type="button"
            className="stop-button"
            onClick={onCancelRun}
            title="Cancel running request"
          >
            <Square size={13} fill="currentColor" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="button"
            className="run-button"
            onClick={onRun}
            title="Run code (Ctrl+Enter or F9)"
          >
            <Play size={14} fill="currentColor" />
            <span>Run</span>
          </button>
        )}
      </div>
    </div>
  );
}

