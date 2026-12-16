import { X } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Ctrl + Enter / F9', description: 'Run code against compiler API' },
  { keys: 'Ctrl + S', description: 'Open Save / Load snippets panel' },
  { keys: 'Alt + L', description: 'Clear execution output' },
  { keys: 'F11', description: 'Toggle full-screen editor' },
  { keys: 'Esc', description: 'Exit full-screen or close modal' },
  { keys: 'Ctrl + = / Ctrl + -', description: 'Increase or decrease editor font size' },
];

export function ShortcutsModal({ isOpen, onClose }: ShortcutsModalProps) {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="shortcuts-modal-title">
      <div className="modal-card modal-card-sm">
        <div className="modal-header">
          <div>
            <h2 id="shortcuts-modal-title">Workspace Shortcuts &amp; Tips</h2>
            <p className="modal-subtitle">
              Keyboard navigation and execution controls for CodeSpace IDE.
            </p>
          </div>
          <button type="button" className="icon-control-button" onClick={onClose} aria-label="Close help">
            <X size={16} />
          </button>
        </div>

        <div className="shortcuts-list">
          {SHORTCUTS.map((item) => (
            <div key={item.keys} className="shortcut-row">
              <span className="shortcut-desc">{item.description}</span>
              <kbd className="shortcut-kbd">{item.keys}</kbd>
            </div>
          ))}
        </div>

        <div className="shortcuts-footer">
          Drag the horizontal divider between the editor and console to resize panels, or double-click it to reset.
        </div>
      </div>
    </div>
  );
}

