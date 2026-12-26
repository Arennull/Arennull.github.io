import { useEffect, useRef, type ReactNode } from 'react';

/** A modal window. Closes with Escape, with its button or by pressing outside. */
export function Dialog({
  open,
  onClose,
  className,
  titleId,
  children,
}: {
  open: boolean;
  onClose: () => void;
  className: string;
  titleId: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`window ${className}`}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && <div className="window-body">{children}</div>}
    </dialog>
  );
}
