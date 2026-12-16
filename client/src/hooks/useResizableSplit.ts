import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';

const SPLIT_STORAGE_KEY = 'codespace.consoleHeight.v1';
const DEFAULT_CONSOLE_HEIGHT = 235;
const MIN_CONSOLE_HEIGHT = 140;
const MIN_EDITOR_HEIGHT = 220;

function getInitialHeight(): number {
  try {
    const raw = window.localStorage.getItem(SPLIT_STORAGE_KEY);
    if (!raw) return DEFAULT_CONSOLE_HEIGHT;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= MIN_CONSOLE_HEIGHT
      ? parsed
      : DEFAULT_CONSOLE_HEIGHT;
  } catch {
    return DEFAULT_CONSOLE_HEIGHT;
  }
}

export function useResizableSplit() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [consoleHeight, setConsoleHeight] = useState<number>(getInitialHeight);
  const [isDragging, setIsDragging] = useState(false);

  const clampHeight = useCallback((candidate: number): number => {
    const containerHeight = containerRef.current?.clientHeight ?? 720;
    const maxConsoleHeight = Math.max(MIN_CONSOLE_HEIGHT, containerHeight - MIN_EDITOR_HEIGHT);
    return Math.min(maxConsoleHeight, Math.max(MIN_CONSOLE_HEIGHT, Math.round(candidate)));
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(SPLIT_STORAGE_KEY, String(consoleHeight));
    } catch {
      // Ignore storage failures.
    }
  }, [consoleHeight]);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();

      const startY = event.clientY;
      const startHeight = consoleHeight;
      setIsDragging(true);

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const delta = startY - moveEvent.clientY;
        setConsoleHeight(clampHeight(startHeight + delta));
      };

      const handlePointerUp = () => {
        setIsDragging(false);
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
    },
    [clampHeight, consoleHeight],
  );

  const handleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setConsoleHeight((prev) => clampHeight(prev + 24));
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setConsoleHeight((prev) => clampHeight(prev - 24));
      }
    },
    [clampHeight],
  );

  const resetSplit = useCallback(() => {
    setConsoleHeight(clampHeight(DEFAULT_CONSOLE_HEIGHT));
  }, [clampHeight]);

  return {
    containerRef,
    consoleHeight,
    isDragging,
    handlePointerDown,
    handleKeyDown,
    resetSplit,
  };
}

