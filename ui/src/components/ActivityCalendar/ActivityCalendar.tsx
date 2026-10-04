import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent } from 'react';
import { shared, text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, radius, space } from '../../tokens/tokens.stylex.js';
import { PulseLegend, pulseFill, pulseLevel } from '../ChangePulse/ChangePulse.js';

export interface ActivityDay {
  /** `YYYY-MM-DD`. */
  date: string;
  count: number;
}

export interface ActivityCalendarProps extends Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'style'>, StyleProps {
  /** One entry per day, oldest first, with no gaps. Usually the last 52 weeks. */
  days: readonly ActivityDay[];
  /** What a count is, singular. Defaults to `commit`. */
  unit?: string;
  /** Cell side in px. */
  cellSize?: number;
}

const GAP = 3;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['', 'Mon', '', 'Wed', '', 'Fri', ''];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const s = stylex.create({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.s2,
    minWidth: 0,
  },
  // As wide as the panel, so a month label past the last week does not make it scroll.
  scroll: { overflowX: 'auto', flexGrow: 1, minWidth: 0, paddingBottom: space.s1 },
  grid: {
    display: 'grid',
    gap: GAP,
    gridAutoFlow: 'column',
    width: 'max-content',
  },
  rows: (cell: number) => ({
    gridTemplateRows: `14px repeat(7, ${cell}px)`,
    gridAutoColumns: `${cell}px`,
  }),
  /** Grid row and column, 1-based. */
  at: (row: number, column: number) => ({
    gridRow: `${row}`,
    gridColumn: `${column}`,
  }),
  month: { whiteSpace: 'nowrap' },
  // Rows carry the ARIA structure; the cells place themselves on the grid.
  row: { display: 'contents' },
  weekday: { paddingRight: space.s2, lineHeight: 1, alignSelf: 'center' },
  labelRows: (cell: number) => ({ gridTemplateRows: `14px repeat(7, ${cell}px)` }),
  weekdays: { display: 'grid', gap: GAP },
  cell: {
    display: 'block',
    aspectRatio: '1',
    borderRadius: radius.xs,
    cursor: 'default',
  },
  footer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.s3,
    flexWrap: 'wrap',
  },
  readout: { color: colors.inkMuted },
  wrap: { display: 'flex', alignItems: 'flex-start', minWidth: 0 },
});

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** `2026-10-02` → `Oct 2, 2026`. UTC, so the label does not move with the viewer's time zone. */
function formatDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/**
 * GitHub-style activity calendar: one column per week (Sunday on top), one cell per day, filled
 * by the change-pulse ramp. Hover or focus a day to read its count under the grid.
 */
export function ActivityCalendar({ days, unit = 'commit', cellSize = 11, xstyle, className, style, ...rest }: ActivityCalendarProps) {
  // The day under the pointer, and the day with keyboard focus. The readout shows the hovered day first.
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const lead = days.length ? weekday(days[0].date) : 0;
  const total = days.reduce((sum, d) => sum + d.count, 0);
  const weeks = Math.ceil((lead + days.length) / 7);

  // A month label sits over the first week that starts in that month, at least 3 weeks after the last label.
  const monthAt = new Map<number, string>();
  let lastLabel = -3;
  for (let w = 0; w < weeks; w++) {
    const first = days[Math.max(0, w * 7 - lead)];
    const month = Number(first.date.slice(5, 7)) - 1;
    const prev = w === 0 ? -1 : Number(days[Math.max(0, (w - 1) * 7 - lead)].date.slice(5, 7)) - 1;
    if (month !== prev && w - lastLabel >= 3) {
      monthAt.set(w, MONTHS[month]);
      lastLabel = w;
    }
  }

  // Arrow keys move between days: left and right by a week, up and down by a day.
  const grid = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // When the year does not fit, start at the latest weeks, as they matter most.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [days.length]);
  // Roving tab stop: the last day focused, else today. Arrow keys move from it, not from the hovered day.
  const [focusable, setFocusable] = useState(days.length - 1);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const to = Math.min(days.length - 1, Math.max(0, Math.min(focusable, days.length - 1) + step));
    setFocusable(to);
    grid.current?.querySelector<HTMLElement>(`[data-index="${to}"]`)?.focus();
  };

  const index = hovered ?? focused;
  const shown = index === null ? null : days[index];

  // ARIA grid: one row per weekday (Sunday first), each with its days oldest first.
  const rows = Array.from({ length: 7 }, (_, r) => days.map((d, i) => ({ d, i })).filter(({ i }) => (lead + i) % 7 === r));

  return (
    <div {...rest} {...sx([s.root, xstyle], className, style)}>
      <div {...stylex.props(s.wrap)}>
        <div aria-hidden {...stylex.props(s.weekdays, s.labelRows(cellSize))}>
          <span />
          {WEEKDAYS.map((w, i) => (
            <span key={i} {...stylex.props(text.label, s.weekday)}>
              {w}
            </span>
          ))}
        </div>
        <div ref={scroller} {...stylex.props(s.scroll)}>
          <div
            ref={grid}
            role="grid"
            onKeyDown={onKeyDown}
            aria-label={`${plural(total, unit)} in the last ${plural(weeks, 'week')}`}
            {...stylex.props(s.grid, s.rows(cellSize))}
          >
            {Array.from({ length: weeks }, (_, w) => (
              <span key={`m${w}`} aria-hidden {...stylex.props(text.label, s.month, s.at(1, w + 1))}>
                {monthAt.get(w) ?? ''}
              </span>
            ))}
            {rows.map((row, r) => (
              <div key={r} role="row" aria-label={WEEKDAY_NAMES[r]} {...stylex.props(s.row)}>
                {row.map(({ d, i }) => {
                  const level = pulseLevel(d.count);
                  return (
                    <i
                      key={d.date}
                      role="gridcell"
                      tabIndex={i === focusable ? 0 : -1}
                      data-index={i}
                      data-date={d.date}
                      data-level={level}
                      aria-label={`${plural(d.count, unit)} on ${formatDay(d.date)}`}
                      onPointerEnter={() => setHovered(i)}
                      onPointerLeave={() => setHovered(null)}
                      onFocus={() => {
                        setFocused(i);
                        setFocusable(i);
                      }}
                      onBlur={() => setFocused(null)}
                      {...stylex.props(s.cell, pulseFill[level], shared.focusRing, s.at(r + 2, Math.floor((lead + i) / 7) + 1))}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div {...stylex.props(s.footer)}>
        <span aria-live="polite" {...stylex.props(text.data, s.readout)}>
          {shown ? `${plural(shown.count, unit)} on ${formatDay(shown.date)}` : `${plural(total, unit)} in the last ${plural(weeks, 'week')}`}
        </span>
        <PulseLegend />
      </div>
    </div>
  );
}
