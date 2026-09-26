import * as stylex from '@stylexjs/stylex';
import {
  useEffect,
  useId,
  useRef,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { media } from '../../lib/media.stylex.js';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, shadows, space } from '../../tokens/tokens.stylex.js';

export type ModalSize = 'sm' | 'md' | 'lg';

export interface ModalProps extends Omit<HTMLAttributes<HTMLDialogElement>, 'title' | 'className' | 'style'>, StyleProps {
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

const modalIn = stylex.keyframes({ from: { opacity: 0, transform: 'translateY(6px) scale(0.99)' } });
const fadeIn = stylex.keyframes({ from: { opacity: 0 } });

const s = stylex.create({
  dialog: {
    boxSizing: 'border-box',
    maxHeight: 'calc(100vh - 64px)',
    marginTop: '12vh',
    marginInline: 'auto',
    marginBottom: 'auto',
    padding: 0,
    overflow: 'hidden',
    borderWidth: 0,
    borderRadius: radius.md,
    backgroundColor: colors.panel,
    color: colors.ink,
    boxShadow: shadows.overlay,
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: '21px',
    outlineStyle: 'none',
    animationName: { default: null, [media.motionOk]: modalIn },
    animationDuration: '140ms',
    animationTimingFunction: 'ease-out',
    '::backdrop': {
      backgroundColor: colors.scrim,
      animationName: { default: null, [media.motionOk]: fadeIn },
      animationDuration: '140ms',
    },
  },
  sm: { width: 'min(400px, calc(100vw - 32px))' },
  md: { width: 'min(560px, calc(100vw - 32px))' },
  lg: { width: 'min(800px, calc(100vw - 32px))' },
  bare: { width: 'fit-content', maxWidth: 'calc(100vw - 32px)', overflow: 'visible', backgroundColor: 'transparent', boxShadow: 'none' },
  box: { display: 'flex', flexDirection: 'column', maxHeight: 'inherit' },
  head: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space.s4,
    paddingTop: space.s4,
    paddingRight: space.s4,
    paddingBottom: space.s3,
    paddingLeft: space.s6,
  },
  title: { margin: 0, marginTop: space.s1, fontSize: 16, lineHeight: '24px', fontWeight: 600, letterSpacing: '-0.01em' },
  desc: { margin: 0, marginTop: 2, fontSize: 13, lineHeight: '19px', color: colors.inkMuted },
  close: {
    flexShrink: 0,
    width: 28,
    height: 28,
    borderWidth: 0,
    borderRadius: radius.sm,
    backgroundColor: { default: 'transparent', ':hover': colors.raised },
    fontFamily: fonts.sans,
    fontSize: 20,
    lineHeight: 1,
    color: { default: colors.inkFaint, ':hover': colors.ink },
    cursor: 'pointer',
  },
  body: { paddingInline: space.s6, paddingBottom: space.s6, overflowY: 'auto' },
  bodyAfterHead: { paddingTop: space.s2 },
  foot: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: space.s2,
    paddingBlock: space.s3,
    paddingInline: space.s6,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    backgroundColor: colors.canvas,
  },
});

/** Keeps the page from scrolling behind open modals; counts nested ones. */
let openModals = 0;
let savedOverflow = '';
function lockScroll() {
  if (openModals++ === 0) {
    savedOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
  }
  return () => {
    if (--openModals === 0) document.documentElement.style.overflow = savedOverflow;
  };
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
  xstyle,
  className,
  style,
  children,
  ...rest
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    const unlock = lockScroll();
    return () => {
      unlock();
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    };
  }, [open]);

  // Escape fires `cancel`; keep the dialog open until the parent flips `open`.
  const onCancel = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    onClose();
  };

  // The content fills the dialog box, so a click on the element itself is the backdrop.
  const onClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (closeOnBackdrop && e.target === e.currentTarget) onClose();
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={title ? titleId : undefined}
      aria-describedby={description ? descId : undefined}
      onCancel={onCancel}
      onClick={onClick}
      {...rest}
      {...sx([s.dialog, bare ? s.bare : s[size], xstyle], className, style)}
    >
      {open &&
        (bare ? (
          children
        ) : (
          <div {...stylex.props(s.box)}>
            {(title || description) && (
              <header {...stylex.props(s.head)}>
                <div>
                  {title && (
                    <h2 id={titleId} {...stylex.props(s.title)}>
                      {title}
                    </h2>
                  )}
                  {description && (
                    <p id={descId} {...stylex.props(s.desc)}>
                      {description}
                    </p>
                  )}
                </div>
                <button type="button" aria-label="Close" onClick={onClose} {...stylex.props(s.close, shared.focusRing)}>
                  ×
                </button>
              </header>
            )}
            <div {...stylex.props(s.body, Boolean(title || description) && s.bodyAfterHead)}>{children}</div>
            {footer && <footer {...stylex.props(s.foot)}>{footer}</footer>}
          </div>
        ))}
    </dialog>
  );
}
