import { useEffect } from 'react';
import { gamepad } from '../engine/input';

/** Whatever is on top and waits for an answer. */
const SCREENS = '.title, .trouble, [role="dialog"], .talk, .naming';
const ITEMS = 'button:not(:disabled), input:not(:disabled), a[href]';

const topScreen = () => [...document.querySelectorAll<HTMLElement>(SCREENS)].at(-1) ?? null;

function items(screen: HTMLElement): HTMLElement[] {
  return [...screen.querySelectorAll<HTMLElement>(ITEMS)].filter(
    // A group of options is one stop, as with the tab key.
    (item) => !(item instanceof HTMLInputElement) || item.type !== 'radio' || item.checked,
  );
}

function move(screen: HTMLElement, by: 1 | -1) {
  const all = items(screen);
  const at = all.indexOf(document.activeElement as HTMLElement);
  const to = at < 0 ? (by > 0 ? 0 : all.length - 1) : (at + by + all.length) % all.length;
  all[to]?.focus();
  all[to]?.scrollIntoView({ block: 'nearest' });
}

/** Left and right on a slider or a group of options, when there is no keyboard to do it. */
function adjust(by: 1 | -1) {
  const item = document.activeElement;
  if (!(item instanceof HTMLInputElement)) return;
  if (item.type === 'range') {
    if (by > 0) item.stepUp();
    else item.stepDown();
    item.dispatchEvent(new Event('input', { bubbles: true }));
  } else if (item.type === 'radio') {
    const group = [...document.querySelectorAll<HTMLInputElement>(`input[name="${item.name}"]`)];
    const next = group[(group.indexOf(item) + by + group.length) % group.length];
    next?.focus();
    next?.click();
  }
}

const PAD = { accept: 0, back: 1, up: 12, down: 13, left: 14, right: 15 } as const;

/** Every menu can be walked with the arrows and with a gamepad, not only with the tab key. */
export function useMenuKeys() {
  useEffect(() => {
    const off = new AbortController();
    const { signal } = off;
    const onKey = (e: KeyboardEvent) => {
      const by = e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0;
      const screen = by && topScreen();
      if (!by || !screen || e.defaultPrevented) return;
      e.preventDefault();
      move(screen, by);
    };
    addEventListener('keydown', onKey, { signal });

    let frame = 0;
    const held = new Set<string>();
    let before: HTMLElement | null = null;
    const poll = () => {
      const pad = gamepad();
      frame = pad ? requestAnimationFrame(poll) : 0;
      if (!pad) return;
      const screen = topScreen();
      // The press that brought a screen up is not an answer to it.
      const arrived = screen !== before;
      before = screen;
      const pressed = (button: number) => pad.buttons[button]?.pressed ?? false;
      const now: Record<keyof typeof PAD, boolean> = {
        accept: pressed(PAD.accept),
        back: pressed(PAD.back),
        up: pressed(PAD.up) || (pad.axes[1] ?? 0) < -0.6,
        down: pressed(PAD.down) || (pad.axes[1] ?? 0) > 0.6,
        left: pressed(PAD.left) || (pad.axes[0] ?? 0) < -0.6,
        right: pressed(PAD.right) || (pad.axes[0] ?? 0) > 0.6,
      };
      for (const [name, down] of Object.entries(now) as [keyof typeof PAD, boolean][]) {
        const fresh = down && !held.has(name);
        if (down) held.add(name);
        else held.delete(name);
        if (!fresh || !screen || arrived) continue;
        if (name === 'up' || name === 'down') move(screen, name === 'down' ? 1 : -1);
        else if (name === 'left' || name === 'right') adjust(name === 'right' ? 1 : -1);
        else if (name === 'accept') {
          if (screen.contains(document.activeElement))
            (document.activeElement as HTMLElement).click();
          else move(screen, 1);
        } else {
          const escape = { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true };
          (document.activeElement ?? screen).dispatchEvent(new KeyboardEvent('keydown', escape));
        }
      }
    };
    const begin = () => {
      if (!frame) frame = requestAnimationFrame(poll);
    };
    addEventListener('gamepadconnected', begin, { signal });
    begin();
    return () => {
      off.abort();
      cancelAnimationFrame(frame);
    };
  }, []);
}
