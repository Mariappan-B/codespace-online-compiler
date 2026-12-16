import { useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { Download, FolderUp, Save, Trash2, X } from 'lucide-react';
import { getLanguageConfig } from '../../constants/languages';
import type { LanguageConfig, LanguageId, SavedSnippet } from '../../types/compiler';

interface SnippetsModalProps {
  isOpen: boolean;
  currentLanguage: LanguageConfig;
  sourceCode: string;
  stdin: string;
  snippets: SavedSnippet[];
  onClose: () => void;
  onSaveSnippet: (title: string) => Promise<void>;
  onLoadSnippet: (snippet: SavedSnippet) => void;
  onDeleteSnippet: (id: string) => Promise<void>;
  onImportLocalFile: (language: LanguageId, content: string) => void;
}

const EXTENSION_TO_LANGUAGE: Record<string, LanguageId> = {
  c: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  java: 'java',
  py: 'python',
  cs: 'csharp',
};

export function SnippetsModal({
  isOpen,
  currentLanguage,
  sourceCode,
  stdin,
  snippets,
  onClose,
  onSaveSnippet,
  onLoadSnippet,
  onDeleteSnippet,
  onImportLocalFile,
}: SnippetsModalProps) {
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  async function handleSaveSubmit(event: FormEvent) {
    event.preventDefault();
    if (!sourceCode.trim()) {
      setStatusNotice('Cannot save an empty editor.');
      return;
    }
    setSaving(true);
    try {
      await onSaveSnippet(title);
      setTitle('');
      setStatusNotice('Snippet saved to local workspace.');
    } finally {
      setSaving(false);
    }
  }

  function handleDownloadCurrent() {
    const blob = new Blob([sourceCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = currentLanguage.fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const detectedLanguage = EXTENSION_TO_LANGUAGE[ext] ?? currentLanguage.id;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportLocalFile(detectedLanguage, reader.result);
        setStatusNotice(`Loaded ${file.name} (${getLanguageConfig(detectedLanguage).label}).`);
        onClose();
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="snippets-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 id="snippets-modal-title">Save &amp; Load Code</h2>
            <p className="modal-subtitle">
              Snippets are stored locally now and use a storage service ready for platform API sync.
            </p>
          </div>
          <button type="button" className="icon-control-button" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        <form className="snippet-save-form" onSubmit={handleSaveSubmit}>
          <input
            type="text"
            className="text-input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={`Snippet name (e.g., ${currentLanguage.label} Binary Search)`}
            maxLength={80}
          />
          <button type="submit" className="run-button" disabled={saving}>
            <Save size={14} />
            <span>{saving ? 'Saving...' : 'Save Current'}</span>
          </button>
        </form>

        <div className="modal-file-actions">
          <button type="button" className="secondary-button" onClick={handleDownloadCurrent}>
            <Download size={14} />
            <span>Download {currentLanguage.fileName}</span>
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={() => fileInputRef.current?.click()}
          >
            <FolderUp size={14} />
            <span>Open Local File</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".c,.cpp,.cc,.cxx,.java,.py,.cs,.txt"
            onChange={handleFileSelected}
            hidden
          />

          <span className="modal-meta-note">
            Current: {currentLanguage.label} · {stdin ? `${stdin.length} stdin chars` : 'no stdin'}
          </span>
        </div>

        {statusNotice && <p className="modal-notice">{statusNotice}</p>}

        <div className="snippets-list">
          {snippets.length === 0 ? (
            <div className="empty-snippets">
              No saved snippets yet. Save your current workspace above to access it anytime.
            </div>
          ) : (
            snippets.map((snippet) => {
              const lang = getLanguageConfig(snippet.language);
              return (
                <div key={snippet.id} className="snippet-row">
                  <div className="snippet-info">
                    <div className="snippet-title-row">
                      <span className="snippet-title">{snippet.title}</span>
                      <span className="snippet-lang-badge">{lang.label}</span>
                    </div>
                    <span className="snippet-meta">
                      Updated {new Date(snippet.updatedAt).toLocaleString()}
                      {snippet.stdin ? ' · includes stdin' : ''}
                    </span>
                  </div>
                  <div className="snippet-row-actions">
                    <button
                      type="button"
                      className="secondary-button compact-btn"
                      onClick={() => {
                        onLoadSnippet(snippet);
                        onClose();
                      }}
                    >
                      Load
                    </button>
                    <button
                      type="button"
                      className="icon-control-button danger"
                      onClick={() => void onDeleteSnippet(snippet.id)}
                      title="Delete snippet"
                      aria-label={`Delete ${snippet.title}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

