import {
  useEffect,
  useId,
  useRef,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { cx } from '../../lib/cx.js';

export type ModalSize = 'sm' | 'md' | 'lg';

export interface ModalProps extends Omit<HTMLAttributes<HTMLDialogElement>, 'title'> {
  open: boolean;
  /** Called on Escape, the close button and (unless disabled) a backdrop click. */
  onClose: () => void;
  /** Heading; also the dialog's accessible name. Without it, pass `aria-label`. */
  title?: ReactNode;
  /** One line under the title; becomes the accessible description. */
  description?: ReactNode;
  /** Right-aligned actions. Put the primary action last. */
  footer?: ReactNode;
  /** `sm` 400px confirmations · `md` 560px forms · `lg` 800px inspectors. */
  size?: ModalSize;
  /** No header, padding or footer — for hosting a `CommandPalette`. */
  bare?: boolean;
  /** Close when the dim backdrop is clicked. Turn off for forms with unsaved input. */
  closeOnBackdrop?: boolean;
  children?: ReactNode;
}

/**
 * A modal dialog on the native `<dialog>`: the browser traps focus, blocks the page, closes on
 * Escape and returns focus to the trigger. Controlled — render it and toggle `open`.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  footer,
  size = 'md',
  bare,
  closeOnBackdrop = true,
  className,
  children,
  ...rest
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [open]);

  // Escape fires `cancel`; keep the dialog open until the parent flips `open`.
  const onCancel = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    onClose();
  };

  // The dialog box fills the element, so a click on the element itself is the backdrop.
  const onClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (closeOnBackdrop && e.target === e.currentTarget) onClose();
  };

  return (
    <dialog
      ref={ref}
      className={cx('am-modal', `am-modal--${size}`, bare && 'am-modal--bare', className)}
      aria-labelledby={title ? titleId : undefined}
      aria-describedby={description ? descId : undefined}
      onCancel={onCancel}
      onClick={onClick}
      {...rest}
    >
      {open &&
        (bare ? (
          children
        ) : (
          <div className="am-modal__box">
            {(title || description) && (
              <header className="am-modal__head">
                <div>
                  {title && (
                    <h2 id={titleId} className="am-modal__title">
                      {title}
                    </h2>
                  )}
                  {description && (
                    <p id={descId} className="am-modal__desc">
                      {description}
                    </p>
                  )}
                </div>
                <button type="button" className="am-modal__close" aria-label="Close" onClick={onClose}>
                  ×
                </button>
              </header>
            )}
            <div className="am-modal__body">{children}</div>
            {footer && <footer className="am-modal__foot">{footer}</footer>}
          </div>
        ))}
    </dialog>
  );
}
