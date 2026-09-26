import type { HTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';
import { formatInt } from '../../lib/format.js';
import { CodeBlock } from '../CodeBlock/CodeBlock.js';

export type PackSegmentTone = 'accent' | 'confirmed' | 'pending' | 'faint' | 'crit';

export interface PackSegment {
  label: string;
  tokens: number;
  tone?: PackSegmentTone;
}

export interface PackBudgetProps extends HTMLAttributes<HTMLDivElement> {
  /** Shown as a command line, e.g. `map pack feature:map-pack`. Omit to hide. */
  command?: string;
  budget: number;
  /** In pack order: feature+surface, decisions, zones+paths, owners+crit. */
  segments: readonly PackSegment[];
}

const DEFAULT_TONES: PackSegmentTone[] = ['accent', 'confirmed', 'pending', 'faint'];

/** What an agent pack spends its token budget on, against the budget. */
export function PackBudget({ command, budget, segments, className, ...rest }: PackBudgetProps) {
  const used = segments.reduce((sum, s) => sum + s.tokens, 0);
  const over = used > budget;
  const remaining = Math.max(0, budget - used);
  const share = budget > 0 ? Math.round((used / budget) * 100) : 0;
  const tone = (s: PackSegment, i: number) => s.tone ?? DEFAULT_TONES[i % DEFAULT_TONES.length];

  return (
    <div className={cx('am-budget', over && 'am-budget--over', className)} {...rest}>
      {command && <CodeBlock>{command}</CodeBlock>}
      <div className="am-budget__bar" aria-hidden>
        {segments.map((s, i) => (
          <span key={s.label} className={`am-seg--${tone(s, i)}`} style={{ flexGrow: s.tokens }} />
        ))}
        {remaining > 0 && <span className="am-seg--empty" style={{ flexGrow: remaining }} />}
      </div>
      <ul className="am-budget__legend">
        {segments.map((s, i) => (
          <li key={s.label}>
            <i className={`am-seg--${tone(s, i)}`} aria-hidden />
            {s.label}
            <b>{formatInt(s.tokens)}</b>
          </li>
        ))}
      </ul>
      <div className="am-budget__total">
        <span>
          {formatInt(used)} / {formatInt(budget)} tok
        </span>
        <span>{over ? `${formatInt(used - budget)} over budget` : `${share}% of budget`}</span>
      </div>
    </div>
  );
}
