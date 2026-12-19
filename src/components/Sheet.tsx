import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface SheetProps {
  title: string;
  eyebrow?: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}

/**
 * Bottom sheet on phones, centered dialog on larger screens. Built on the native
 * <dialog> element so focus trapping, Escape, and background inertness work.
 */
export function Sheet({ title, eyebrow, description, onClose, children, className = '' }: SheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      try {
        dialog.showModal();
      } catch {
        dialog.setAttribute('open', '');
      }
    }
    // showModal() focuses the close button. Focus the dialog itself instead so
    // no ring shows on open; Tab still reaches the close button first.
    dialog.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      className={`sheet ${className}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="sheet__panel">
        <div className="sheet__grip" aria-hidden="true" />
        <header className="sheet__head">
          <div className="sheet__heading">
            {eyebrow && <p className="sheet__eyebrow">{eyebrow}</p>}
            <h2 id={titleId} className="sheet__title">
              {title}
            </h2>
            {description && <p className="sheet__desc">{description}</p>}
          </div>
          <button type="button" className="icon-btn sheet__close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </header>
        <div className="sheet__body">{children}</div>
      </div>
    </dialog>
  );
}
