import { useId, type ReactNode } from 'react';

/** A sheet over the valley. Escape goes back. */
export function Panel({
  title,
  onBack,
  className = '',
  children,
}: {
  title: string;
  onBack: () => void;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      className={`sheet ${className}`}
      role="dialog"
      aria-modal="true"
      // A click on the bare sheet keeps the keyboard inside it.
      tabIndex={-1}
      aria-labelledby={id}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        e.stopPropagation();
        onBack();
      }}
    >
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}
