import { ChevronDown } from 'lucide-react';
import type { LanguageConfig, LanguageId } from '../../types/compiler';

interface LanguageSelectorProps {
  languages: LanguageConfig[];
  selectedLanguage: LanguageId;
  compilerLabel: string;
  onChange: (language: LanguageId) => void;
}

export function LanguageSelector({
  languages,
  selectedLanguage,
  compilerLabel,
  onChange,
}: LanguageSelectorProps) {
  return (
    <div className="language-picker-wrap">
      <label htmlFor="language-select">Language</label>
      <div className="select-wrap">
        <select
          id="language-select"
          value={selectedLanguage}
          onChange={(event) => onChange(event.target.value as LanguageId)}
        >
          {languages.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <ChevronDown size={14} aria-hidden="true" />
      </div>
      <span className="version-label" title="Compiler / Runtime">
        {compilerLabel}
      </span>
    </div>
  );
}

