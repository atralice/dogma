import * as stylex from '@stylexjs/stylex';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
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

interface DialogBaseProps extends Omit<HTMLAttributes<HTMLDialogElement>, 'className' | 'style'>, StyleProps {
  open: boolean;
  /** Called on Escape, the header's close button and (unless disabled) a backdrop click. */
  onClose: () => void;
  /** Close when the dim backdrop is clicked. Turn off for forms with unsaved input. */
  closeOnBackdrop?: boolean;
  children?: ReactNode;
}

export interface ModalProps extends DialogBaseProps {
  /** `sm` 400px confirmations · `md` 560px forms · `lg` 800px inspectors. */
  size?: ModalSize;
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
  body: { paddingInline: space.s6, paddingTop: space.s6, paddingBottom: space.s6, overflowY: 'auto' },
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

/** What the modal's parts share. `ModalHeader`/`ModalTitle`/`ModalDescription` register so the dialog is named only by what exists. */
interface ModalContextValue {
  state: { hasHeader: boolean };
  actions: { close: () => void; register: (part: 'header' | 'title' | 'description') => () => void };
  meta: { titleId: string; descriptionId: string };
}

const ModalContext = createContext<ModalContextValue | null>(null);

function useModal(part: string) {
  const ctx = use(ModalContext);
  if (!ctx) throw new Error(`<${part}> must be inside <Modal>`);
  return ctx;
}

function Dialog({
  open,
  onClose,
  closeOnBackdrop = true,
  surface,
  xstyle,
  className,
  style,
  children,
  ...rest
}: DialogBaseProps & { surface: stylex.StyleXStyles }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [parts, setParts] = useState({ header: 0, title: 0, description: 0 });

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

  const register = useCallback((part: keyof typeof parts) => {
    setParts((p) => ({ ...p, [part]: p[part] + 1 }));
    return () => setParts((p) => ({ ...p, [part]: p[part] - 1 }));
  }, []);

  const context = useMemo<ModalContextValue>(
    () => ({
      state: { hasHeader: parts.header > 0 },
      actions: { close: onClose, register },
      meta: { titleId, descriptionId },
    }),
    [parts.header, onClose, register, titleId, descriptionId],
  );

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
      aria-labelledby={parts.title > 0 ? titleId : undefined}
      aria-describedby={parts.description > 0 ? descriptionId : undefined}
      onCancel={onCancel}
      onClick={onClick}
      {...rest}
      {...sx([s.dialog, surface, xstyle], className, style)}
    >
      <ModalContext value={context}>{open && children}</ModalContext>
    </dialog>
  );
}

function useRegister(part: 'header' | 'title' | 'description', name: string) {
  const { actions } = useModal(name);
  const { register } = actions;
  useLayoutEffect(() => register(part), [register, part]);
}

/**
 * A modal dialog on the native `<dialog>`: the browser traps focus, blocks the page, closes on
 * Escape and returns focus to the trigger. Controlled — render it and toggle `open`.
 *
 * Compose the panel from parts: `ModalHeader` (with `ModalTitle`, `ModalDescription` and the
 * close button), `ModalBody`, `ModalFooter`. Without a `ModalTitle`, pass `aria-label`.
 */
export function Modal({ size = 'md', children, ...rest }: ModalProps) {
  return (
    <Dialog {...rest} surface={s[size]}>
      <div {...stylex.props(s.box)}>{children}</div>
    </Dialog>
  );
}

/**
 * A modal with no panel of its own, for content that brings one — a `CommandPalette`.
 * Name it with `aria-label`.
 */
export function BareModal(props: DialogBaseProps) {
  return <Dialog {...props} surface={s.bare} />;
}

type PartProps = Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'> & StyleProps;

/** Title, description and the close button. */
export function ModalHeader({ children, xstyle, className, style, ...rest }: PartProps) {
  const { actions } = useModal('ModalHeader');
  useRegister('header', 'ModalHeader');
  return (
    <header {...rest} {...sx([s.head, xstyle], className, style)}>
      <div>{children}</div>
      <button type="button" aria-label="Close" onClick={actions.close} {...stylex.props(s.close, shared.focusRing)}>
        ×
      </button>
    </header>
  );
}

/** The heading; names the dialog. */
export function ModalTitle({ xstyle, className, style, ...rest }: PartProps) {
  const { meta } = useModal('ModalTitle');
  useRegister('title', 'ModalTitle');
  return <h2 {...rest} id={meta.titleId} {...sx([s.title, xstyle], className, style)} />;
}

/** One line under the title; describes the dialog. */
export function ModalDescription({ xstyle, className, style, ...rest }: PartProps) {
  const { meta } = useModal('ModalDescription');
  useRegister('description', 'ModalDescription');
  return <p {...rest} id={meta.descriptionId} {...sx([s.desc, xstyle], className, style)} />;
}

/** The scrolling content area. */
export function ModalBody({ xstyle, className, style, ...rest }: PartProps) {
  const { state } = useModal('ModalBody');
  return <div {...rest} {...sx([s.body, state.hasHeader && s.bodyAfterHead, xstyle], className, style)} />;
}

/** Right-aligned actions. Put the primary action last. */
export function ModalFooter({ xstyle, className, style, ...rest }: PartProps) {
  return <footer {...rest} {...sx([s.foot, xstyle], className, style)} />;
}
