import { useEffect } from 'react';

interface KeyboardShortcutHandlers {
  onRun: () => void;
  onSave: () => void;
  onClearOutput: () => void;
  onToggleFullscreen: () => void;
  onExitFullscreenOrModal: () => void;
  onIncreaseFontSize: () => void;
  onDecreaseFontSize: () => void;
}

export function useKeyboardShortcuts(handlers: KeyboardShortcutHandlers): void {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const mod = event.ctrlKey || event.metaKey;

      if ((mod && event.key === 'Enter') || event.key === 'F9') {
        event.preventDefault();
        handlers.onRun();
        return;
      }

      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault();
        handlers.onSave();
        return;
      }

      if (event.altKey && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        handlers.onClearOutput();
        return;
      }

      if (event.key === 'F11') {
        event.preventDefault();
        handlers.onToggleFullscreen();
        return;
      }

      if (event.key === 'Escape') {
        handlers.onExitFullscreenOrModal();
        return;
      }

      if (mod && (event.key === '=' || event.key === '+')) {
        event.preventDefault();
        handlers.onIncreaseFontSize();
        return;
      }

      if (mod && event.key === '-') {
        event.preventDefault();
        handlers.onDecreaseFontSize();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handlers]);
}

