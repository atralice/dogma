'use client';

import { useState, type CSSProperties } from 'react';
import { Button, Tag, Text } from '@appmap/ui';
import type { DecisionView } from '@/lib/glance';

// One decision, as a compact line that opens to the full question. Shared by the Decisions page, the Map
// panel and the feature page, so a decision reads the same everywhere.

export type AnswerHandler = (value: string | number, label: string, why: string | undefined, change: boolean) => void;

const rule: CSSProperties = { borderTop: '1px solid color-mix(in srgb, currentColor 12%, transparent)' };
const line = 'color-mix(in srgb, currentColor 22%, transparent)';
const field: CSSProperties = {
  font: 'inherit',
  color: 'inherit',
  padding: '6px 8px',
  background: 'color-mix(in srgb, currentColor 5%, transparent)',
  border: `1px solid ${line}`,
  borderRadius: '4px',
};

/** The options as buttons; the suggested one is marked. */
export function AnswerForm({ d, onAnswer, change, onDone }: { d: DecisionView; onAnswer: AnswerHandler; change: boolean; onDone?: () => void }) {
  const [value, setValue] = useState<string | number | undefined>(change ? undefined : d.proposed?.value);
  const [why, setWhy] = useState('');
  const chosen = d.options.find((o) => String(o.value) === String(value));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div role="radiogroup" aria-label={`Answer ${d.id}`} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {d.options.map((o) => {
          const selected = String(o.value) === String(value);
          const current = d.answer && String(d.answer.value) === String(o.value);
          return (
            <button
              key={String(o.value)}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={change && current}
              onClick={() => setValue(o.value)}
              style={{
                ...field,
                textAlign: 'left',
                cursor: change && current ? 'default' : 'pointer',
                borderColor: selected ? 'currentColor' : line,
                opacity: change && current ? 0.5 : 1,
              }}
            >
              <Text>{o.label}</Text>
              {d.proposed && String(d.proposed.value) === String(o.value) && (
                <Text variant="small" tone="accent"> · suggested by {d.proposed.by}</Text>
              )}
              {change && current && <Text variant="small" tone="muted"> · current answer</Text>}
            </button>
          );
        })}
      </div>
      <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Your reason, in your words (optional)" style={field} />
      <div style={{ display: 'flex', gap: '8px' }}>
        <Button
          size="sm"
          variant="primary"
          disabled={!chosen}
          onClick={() => {
            if (!chosen) return;
            onAnswer(chosen.value, chosen.label, why.trim() || undefined, change);
            onDone?.();
          }}
        >
          {change ? 'Change answer' : 'Answer'}
        </Button>
        {onDone && <Button size="sm" variant="ghost" onClick={onDone}>Cancel</Button>}
      </div>
    </div>
  );
}

/** "#27", with whether the code change is still in progress (open ticket) or done (closed). */
function FollowUp({ f }: { f: NonNullable<DecisionView['followUp']> }) {
  const state = f.state === 'closed' ? 'done' : f.state === 'open' ? 'in progress' : undefined;
  return (
    <a href={f.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'inherit', textDecoration: 'none', whiteSpace: 'nowrap' }}>
      <Tag tone={f.state === 'closed' ? 'confirmed' : 'pending'}>{state ? `code ${state} ${f.label}` : `code change ${f.label}`}</Tag>
    </a>
  );
}

function Summary({ d, mine }: { d: DecisionView; mine?: boolean }) {
  if (d.answer) {
    return (
      <>
        <Text>{d.answer.label}</Text>
        {d.followUp && <> <FollowUp f={d.followUp} /></>}
      </>
    );
  }
  const waiting = mine || !d.assignee ? 'Open' : `Open, waiting for ${d.assignee.name}`;
  return <Text tone="muted">{d.proposed ? `${waiting} · suggested: ${d.proposed.label}` : waiting}</Text>;
}

export function DecisionItem({
  d,
  history = [],
  onAnswer,
  queued,
  showScope = true,
  mine,
}: {
  d: DecisionView;
  history?: DecisionView[];
  onAnswer?: AnswerHandler;
  /** This decision has a pending edit in the Changes draft. */
  queued?: boolean;
  showScope?: boolean;
  /** Shown in the signed-in person's own queue: no need to say who it waits for. */
  mine?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  return (
    <div style={{ ...rule, paddingBlock: '10px' }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        style={{ all: 'unset', cursor: 'pointer', display: 'flex', gap: '12px', alignItems: 'baseline', width: '100%', flexWrap: 'wrap' }}
      >
        <Text variant="small" tone="faint" style={{ fontFamily: 'var(--font-mono, monospace)', minWidth: '40px' }}>{d.id}</Text>
        <Text style={{ fontWeight: 600 }}>{d.title}</Text>
        <span style={{ flex: '1 1 200px', minWidth: 0 }}><Summary d={d} mine={mine} /></span>
        {queued && <Tag tone="pending">in Changes</Tag>}
        <Text variant="small" tone="faint">
          {d.answer ? d.answer.byline.split(',')[0] : d.state === 'proposed' ? 'proposed' : 'open'}
          {showScope && ` · ${d.scopeTitle}`}
        </Text>
      </button>

      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px', paddingLeft: '52px' }}>
          <Text variant="small" tone="muted">{d.question}</Text>
          {!d.answer && onAnswer ? (
            <AnswerForm d={d} onAnswer={onAnswer} change={false} />
          ) : (
            <ul style={{ margin: 0, paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              {d.options.map((o) => {
                const chosen = d.answer && String(d.answer.value) === String(o.value);
                const suggested = d.proposed && String(d.proposed.value) === String(o.value);
                return (
                  <li key={String(o.value)} style={{ listStyle: chosen ? '"✓  "' : 'circle' }}>
                    <Text variant="small" tone={chosen ? 'default' : 'muted'}>{o.label}</Text>
                    {suggested && <Text variant="small" tone="accent"> · suggested by {d.proposed!.by}</Text>}
                  </li>
                );
              })}
            </ul>
          )}
          {d.answer?.why && <Text variant="small">Why: {d.answer.why}</Text>}
          {d.followUp && (
            <Text variant="small" tone="muted">
              The code change for this answer is tracked in{' '}
              <a href={d.followUp.url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>{d.followUp.label}</a>
              {d.followUp.state === 'closed' ? ' (closed: done).' : d.followUp.state === 'open' ? ' (open: the code does not follow this answer yet).' : '.'}
            </Text>
          )}
          {d.answer?.said && <Text variant="small" tone="muted">In their words: “{d.answer.said.text}”</Text>}
          {!d.answer && d.proposed?.why && <Text variant="small" tone="muted">{d.proposed.by}'s reason: {d.proposed.why}</Text>}
          <Text variant="small" tone="faint">
            {d.answer ? `Answered by ${d.answer.byline}` : `Waiting for ${d.assignee?.name ?? 'the person who decides this area'}`} · {d.scopeTitle}
          </Text>
          {history.length > 0 && (
            <div>
              <Text variant="small" tone="muted">Earlier answers:</Text>
              {[...history].reverse().map((h) => (
                <Text key={h.uid} variant="small" tone="faint" as="p">
                  {h.id}: {h.answer?.label ?? 'no answer'} ({h.answer?.byline ?? h.state})
                </Text>
              ))}
            </div>
          )}
          {d.answer && onAnswer && (changing ? (
            <AnswerForm d={d} onAnswer={onAnswer} change onDone={() => setChanging(false)} />
          ) : (
            <div><Button size="sm" variant="ghost" onClick={() => setChanging(true)}>Change answer</Button></div>
          ))}
        </div>
      )}
    </div>
  );
}
