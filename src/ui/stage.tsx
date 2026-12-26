import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { defaultHero, type Hero } from '../game/hero';
import type { Realm, Scene } from '../world/Realm';

interface Stage {
  /** The living picture, or null where it cannot be drawn: the tale goes on without it. */
  realm: Realm | null;
  reducedMotion: boolean;
  touch: boolean;
  /** Who the visitor is in the tale. */
  hero: Hero;
}

export const StageContext = createContext<Stage>({
  realm: null,
  reducedMotion: false,
  touch: false,
  hero: defaultHero(''),
});

export const useStage = () => useContext(StageContext);

/** Asks the picture for a scene while the component is on screen. */
export function useScene(scene: Scene) {
  const { realm } = useStage();
  const key = JSON.stringify(scene);
  useEffect(() => realm?.setScene(JSON.parse(key) as Scene), [realm, key]);
}

/** A box over the picture. It tells the camera how much room it takes, so nothing hides behind. */
export function Panel({
  className,
  label,
  children,
}: {
  className: string;
  label?: string;
  children: ReactNode;
}) {
  const { realm } = useStage();
  const box = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = box.current;
    if (!element || !realm) return;
    const measure = () => {
      const { left, right, top } = element.getBoundingClientRect();
      // A column on the right leaves the left free; a box along the bottom, what is above.
      const column = left > innerWidth * 0.3 && right > innerWidth * 0.95;
      realm.setInset(
        column
          ? { right: 1 - left / innerWidth, bottom: 0 }
          : { right: 0, bottom: 1 - top / innerHeight },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      realm.setInset({ right: 0, bottom: 0 });
    };
  }, [realm]);

  // Whoever plays without a mouse goes where the tale goes, unless a button has asked for it.
  useEffect(() => {
    if (document.activeElement === document.body) box.current?.focus({ preventScroll: true });
  });

  return (
    <section ref={box} className={`panel ${className}`} aria-label={label} tabIndex={-1}>
      {children}
    </section>
  );
}
