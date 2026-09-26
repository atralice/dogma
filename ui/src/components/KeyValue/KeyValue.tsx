import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes, ReactNode } from 'react';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, space } from '../../tokens/tokens.stylex.js';

export interface KeyValueItem {
  /** Schema field name as written in YAML: `surface`, `depends_on`. */
  term: string;
  value: ReactNode;
}

export interface KeyValueProps extends Omit<HTMLAttributes<HTMLDListElement>, 'className' | 'style'>, StyleProps {
  items: readonly KeyValueItem[];
}

const s = stylex.create({
  list: { display: 'grid', gridTemplateColumns: '96px 1fr', rowGap: space.s2, columnGap: space.s3, margin: 0, fontSize: 13 },
  row: { display: 'contents' },
  term: { fontFamily: fonts.mono, fontSize: 11, lineHeight: '20px', color: colors.inkFaint },
  value: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: space.s1, margin: 0, minHeight: 20, lineHeight: '20px' },
});

/** Inspector field list. Keep items in schema order. */
export function KeyValue({ items, xstyle, className, style, ...rest }: KeyValueProps) {
  return (
    <dl {...rest} {...sx([s.list, xstyle], className, style)}>
      {items.map((item) => (
        <div key={item.term} {...stylex.props(s.row)}>
          <dt {...stylex.props(s.term)}>{item.term}</dt>
          <dd {...stylex.props(s.value)}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
