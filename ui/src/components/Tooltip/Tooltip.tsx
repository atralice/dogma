import * as stylex from '@stylexjs/stylex';
import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../../lib/cx.js';
import { media } from '../../lib/media.stylex.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, shadows, space } from '../../tokens/tokens.stylex.js';
import { Kbd } from '../Kbd/Kbd.js';

export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipProps extends StyleProps {
  /** Short text: what the control does or what a glyph means. Never essential-only information. */
  content: ReactNode;
  /** One focusable element (button, link) — it gets `aria-describedby`. */
  children: ReactElement<{ 'aria-describedby'?: string }>;
  /** Preferred side; flips when it doesn't fit. */
  placement?: TooltipPlacement;
  /** Key shown as a key-cap after the text, e.g. `P`. */
  shortcut?: string;
  /** Hover delay in ms. Keyboard focus shows immediately. */
  delay?: number;
}

const GAP = 6;
const EDGE = 8;

interface Position {
  top: number;
  left: number;
  side: TooltipPlacement;
}

const OPPOSITE: Record<TooltipPlacement, TooltipPlacement> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

const fromBelow = stylex.keyframes({ from: { opacity: 0, transform: 'translateY(2px)' } });
const fromAbove = stylex.keyframes({ from: { opacity: 0, transform: 'translateY(-2px)' } });
const fade = stylex.keyframes({ from: { opacity: 0 } });

const s = stylex.create({
  anchor: { display: 'inline-flex' },
  tip: {
    position: 'fixed',
    zIndex: 1000,
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.s2,
    boxSizing: 'border-box',
    maxWidth: 280,
    paddingBlock: 5,
    paddingInline: space.s2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: colors.raised,
    boxShadow: shadows.overlay,
    fontFamily: fonts.sans,
    fontSize: 12,
    lineHeight: '17px',
    color: colors.ink,
    pointerEvents: 'none',
    animationDuration: '100ms',
    animationTimingFunction: 'ease-out',
  },
  measuring: { top: 0, left: 0, visibility: 'hidden' },
  at: (top: number, left: number) => ({ top, left }),
  top: { animationName: { default: null, [media.motionOk]: fromBelow } },
  bottom: { animationName: { default: null, [media.motionOk]: fromAbove } },
  left: { animationName: { default: null, [media.motionOk]: fade } },
  right: { animationName: { default: null, [media.motionOk]: fade } },
  kbd: { height: 16, minWidth: 16, fontSize: 10 },
});

/** Where the tooltip goes: the preferred side, flipped if it would leave the viewport, clamped to the edges. */
export function placeTooltip(anchor: DOMRect, tip: { width: number; height: number }, placement: TooltipPlacement, viewport: { width: number; height: number }): Position {
  const fits = (side: TooltipPlacement) =>
    side === 'top' ? anchor.top - tip.height - GAP >= EDGE
    : side === 'bottom' ? anchor.bottom + tip.height + GAP <= viewport.height - EDGE
    : side === 'left' ? anchor.left - tip.width - GAP >= EDGE
    : anchor.right + tip.width + GAP <= viewport.width - EDGE;
  const side = fits(placement) || !fits(OPPOSITE[placement]) ? placement : OPPOSITE[placement];

  let top: number;
  let left: number;
  if (side === 'top' || side === 'bottom') {
    top = side === 'top' ? anchor.top - tip.height - GAP : anchor.bottom + GAP;
    left = anchor.left + anchor.width / 2 - tip.width / 2;
  } else {
    left = side === 'left' ? anchor.left - tip.width - GAP : anchor.right + GAP;
    top = anchor.top + anchor.height / 2 - tip.height / 2;
  }
  const clamp = (v: number, size: number, max: number) => Math.min(Math.max(v, EDGE), Math.max(EDGE, max - size - EDGE));
  return { top: clamp(top, tip.height, viewport.height), left: clamp(left, tip.width, viewport.width), side };
}

/**
 * Explains a control or glyph on hover (after `delay`) and on keyboard focus; Escape dismisses.
 * Rendered in a portal inside the nearest `ThemeRoot`, fixed-positioned, so scroll containers
 * don't clip it.
 */
export function Tooltip({ content, children, placement = 'top', shortcut, delay = 400, xstyle, className, style }: TooltipProps) {
  const id = useId();
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<Position | null>(null);

  const show = useCallback((wait: number) => {
    clearTimeout(timer.current);
    if (wait <= 0) setOpen(true);
    else timer.current = setTimeout(() => setOpen(true), wait);
  }, []);
  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setOpen(false);
    setPos(null);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  const measure = useCallback(() => {
    const anchor = anchorRef.current;
    const tip = tipRef.current;
    if (!anchor || !tip) return;
    setPos(
      placeTooltip(anchor.getBoundingClientRect(), { width: tip.offsetWidth, height: tip.offsetHeight }, placement, {
        width: window.innerWidth,
        height: window.innerHeight,
      }),
    );
  }, [placement]);

  useLayoutEffect(() => {
    if (open) measure();
  }, [open, measure]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [open, hide, measure]);

  const trigger = isValidElement(children)
    ? cloneElement(children, {
        'aria-describedby': cx(children.props['aria-describedby'], open && id) || undefined,
      })
    : children;

  const host = anchorRef.current?.closest('[data-am-root]') ?? (typeof document !== 'undefined' ? document.body : null);

  return (
    <span
      ref={anchorRef}
      {...stylex.props(s.anchor)}
      onMouseEnter={() => show(delay)}
      onMouseLeave={hide}
      onFocus={() => show(0)}
      onBlur={hide}
    >
      {trigger}
      {open &&
        host &&
        createPortal(
          <div
            ref={tipRef}
            id={id}
            role="tooltip"
            data-side={pos?.side}
            {...sx([s.tip, pos ? [s.at(pos.top, pos.left), s[pos.side]] : s.measuring, xstyle], className, style)}
          >
            {content}
            {shortcut && (
              <Kbd aria-hidden xstyle={s.kbd}>
                {shortcut}
              </Kbd>
            )}
          </div>,
          host,
        )}
    </span>
  );
}
