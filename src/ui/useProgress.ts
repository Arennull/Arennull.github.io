import { useCallback, useState } from 'react';
import { reduce, restore, type GameEvent, type Progress } from '../game/progress';

const STORAGE_KEY = 'verumbra';

function read(): Progress {
  try {
    return restore(localStorage.getItem(STORAGE_KEY));
  } catch {
    return restore(null);
  }
}

/** How far the tale has got. It survives a reload. */
export function useProgress(): [Progress, (event: GameEvent) => void] {
  const [progress, setProgress] = useState(read);
  const send = useCallback((event: GameEvent) => {
    setProgress((now) => {
      const next = reduce(now, event);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Without storage the journey lasts as long as the page.
      }
      return next;
    });
  }, []);
  return [progress, send];
}
