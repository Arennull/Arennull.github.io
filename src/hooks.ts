import { useEffect, useMemo, useState, type KeyboardEvent, type MouseEvent } from 'react';

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

/** Phones and small machines get fewer trees, fewer particles and fewer frames. */
export function useLowPower(): boolean {
  const narrow = useMediaQuery('(max-width: 820px)');
  return narrow || (navigator.hardwareConcurrency ?? 8) <= 4;
}

/** How soon and how near a click has to follow another to be the second half of a double one. */
const DOUBLE = { ms: 400, px: 24 };

/**
 * Handlers for the root of the game. A double click, or a key held down, must not press
 * the button that has just come up under the pointer: only the one it was aimed at.
 */
export function useSteadyHand() {
  return useMemo(() => {
    let last: { at: number; x: number; y: number; button: Element | null } | null = null;
    return {
      onClickCapture: (e: MouseEvent) => {
        // The keyboard and screen readers click with no pointer.
        if (e.detail === 0) return;
        const button = e.target instanceof Element ? e.target.closest('button, .said') : null;
        const now = { at: performance.now(), x: e.clientX, y: e.clientY, button };
        const double =
          last !== null &&
          now.at - last.at < DOUBLE.ms &&
          Math.hypot(now.x - last.x, now.y - last.y) < DOUBLE.px;
        if (double && button !== last?.button) {
          e.stopPropagation();
          e.preventDefault();
          return;
        }
        last = now;
      },
      onKeyDownCapture: (e: KeyboardEvent) => {
        if (e.repeat && e.key === 'Enter') e.preventDefault();
      },
    };
  }, []);
}

/** Reveals `text` a few characters at a time. Returns the full text when disabled. */
export function useTyped(text: string, enabled: boolean, resetKey = ''): string {
  const [typed, setTyped] = useState({ text, enabled, resetKey, length: 0 });
  // Restart whenever the text or key changes, or typing is switched on (derived state).
  const current = typed.text === text && typed.enabled === enabled && typed.resetKey === resetKey;
  if (!current) setTyped({ text, enabled, resetKey, length: 0 });

  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => {
      setTyped((t) => (t.length >= t.text.length ? t : { ...t, length: t.length + 3 }));
    }, 16);
    return () => window.clearInterval(id);
  }, [enabled, text, resetKey]);

  return enabled ? text.slice(0, current ? typed.length : 0) : text;
}
