'use client';

import { useState, type CSSProperties } from 'react';
import { Button, ChoiceGroup, Tag, Text, TextInput } from '@appmap/ui';
import Link from 'next/link';
import type { DecisionView } from '@/lib/glance';
import { GitHubLink, useDecisionHref } from './RepoLinks';

// One decision, as a compact line that opens to the full question. Shared by the Decisions page, the Map
// panel and the feature page, so a decision reads the same everywhere.

export type AnswerHandler = (value: string | number, label: string, why: string | undefined, change: boolean) => void;

const rule: CSSProperties = { borderTop: '1px solid color-mix(in srgb, currentColor 12%, transparent)' };

/** The options as buttons; the suggested one is marked. */
export function AnswerForm({ d, onAnswer, change, onDone }: { d: DecisionView; onAnswer: AnswerHandler; change: boolean; onDone?: () => void }) {
  const [value, setValue] = useState<string | number | undefined>(
    change || d.options.some((o) => o.refused && String(o.value) === String(d.proposed?.value)) ? undefined : d.proposed?.value,
  );
  const [why, setWhy] = useState('');
  const chosen = d.options.find((o) => String(o.value) === String(value));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <ChoiceGroup
        aria-label={`Answer ${d.id}`}
        value={chosen?.value}
        onChange={setValue}
        options={d.options.map((o) => {
          const current = !!d.answer && String(d.answer.value) === String(o.value);
          const suggested = !!d.proposed && String(d.proposed.value) === String(o.value) && !o.refused;
          return {
            value: o.value,
            label: o.label,
            disabled: change && current,
            meta: change && current ? 'current answer' : suggested ? `suggested by ${d.proposed!.by}` : undefined,
          };
        })}
      />
      <TextInput value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Your reason, in your words (optional)" aria-label="Your reason" />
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

/** The decision card (spec 6c): the options side by side, each with gain, risk, example and the cost to reverse (D-65). The recommendation is marked. */
export function DecisionCard({ d }: { d: DecisionView }) {
  return (
    <div role="list" aria-label={`Options for ${d.id}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
      {d.options.map((o) => {
        const recommended = !!d.proposed && String(d.proposed.value) === String(o.value) && !o.refused;
        const chosen = !!d.answer && String(d.answer.value) === String(o.value);
        const border = chosen || recommended ? 'currentColor' : 'color-mix(in srgb, currentColor 16%, transparent)';
        const row = (term: string, value?: string) =>
          value && (
            <div>
              <Text variant="small" tone="faint">{term}: </Text>
              <Text variant="small">{value}</Text>
            </div>
          );
        return (
          <div key={String(o.value)} role="listitem" aria-label={o.label} style={{ border: `1px solid ${border}`, borderRadius: '8px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px', opacity: o.refused ? 0.7 : 1 }}>
            <Text style={{ fontWeight: 600 }}>{o.label}</Text>
            <span style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap' }}>
              {chosen && <Tag tone="confirmed">answer</Tag>}
              {recommended && <Tag tone="accent">recommended by {d.proposed!.by}</Tag>}
              {o.refused && <Tag tone="crit">refused</Tag>}
            </span>
            {o.card ? (
              <>
                {row('Gain', o.card.gain)}
                {/* An old card (before D-65) has cost in place of risk: show its text. */}
                {row('Risk', o.card.risk ?? (o.card as { cost?: string }).cost)}
                {row('Example', o.card.example)}
                {o.card.reverse && row('Cost to reverse', `${String(o.card.reverse.cost ?? '').replace('-', ' ')}. ${o.card.reverse.why ?? ''}`.trim())}
              </>
            ) : (
              <Text variant="small" tone="faint">No tradeoffs recorded.</Text>
            )}
            {o.refused && <Text variant="small" tone="muted">Refused by {o.refused.by} on {o.refused.at}: {o.refused.why}</Text>}
          </div>
        );
      })}
    </div>
  );
}

/** "#27", with whether the code change is still in progress (open ticket) or done (closed). */
function FollowUp({ f }: { f: NonNullable<DecisionView['followUp']> }) {
  const state = f.state === 'closed' ? 'done' : f.state === 'open' ? 'in progress' : undefined;
  return (
    <GitHubLink href={f.url} onClick={(e) => e.stopPropagation()} style={{ color: 'inherit', textDecoration: 'none', whiteSpace: 'nowrap' }}>
      <Tag tone={f.state === 'closed' ? 'confirmed' : 'pending'}>{state ? `code ${state} ${f.label}` : `code change ${f.label}`}</Tag>
    </GitHubLink>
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
  const refusedProposal = d.options.some((o) => o.refused && String(o.value) === String(d.proposed?.value));
  return <Text tone="muted">{d.proposed && !refusedProposal ? `${waiting} · suggested: ${d.proposed.label}` : waiting}</Text>;
}

export function DecisionItem({
  d,
  history = [],
  onAnswer,
  queued,
  showScope = true,
  mine,
  defaultOpen = false,
  branch,
  waiting,
}: {
  d: DecisionView;
  history?: DecisionView[];
  onAnswer?: AnswerHandler;
  /** This decision has a pending edit in the Changes draft. */
  queued?: boolean;
  showScope?: boolean;
  /** Shown in the signed-in person's own queue: no need to say who it waits for. */
  mine?: boolean;
  /** Start open, with the decision card showing. */
  defaultOpen?: boolean;
  /** A proposal on this branch: its page reads the branch (#147). */
  branch?: string;
  /** In Needs you: how long it waits, for example "2 h". */
  waiting?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [changing, setChanging] = useState(false);
  const href = useDecisionHref(d.uid, branch);
  return (
    <div style={{ ...rule, paddingBlock: '10px' }}>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'baseline' }}>
      {/* The id links to the page of the decision (#147); the rest of the row opens it here. */}
      <Link href={href} style={{ color: 'inherit', minWidth: '40px' }}><Text variant="data" tone="faint">{d.id}</Text></Link>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        style={{ all: 'unset', cursor: 'pointer', display: 'flex', gap: '12px', alignItems: 'baseline', flex: 1, flexWrap: 'wrap' }}
      >
        <Text style={{ fontWeight: 600 }}>{d.title}</Text>
        <span style={{ flex: '1 1 200px', minWidth: 0 }}><Summary d={d} mine={mine} /></span>
        {queued && <Tag tone="pending">in Changes</Tag>}
        <Text variant="small" tone="faint">
          {d.answer ? d.answer.byline.split(',')[0] : d.state === 'proposed' ? 'proposed' : 'open'}
          {waiting && ` · waiting ${waiting}`}
          {showScope && ` · ${d.scopeTitle}`}
        </Text>
      </button>
      </div>

      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px', paddingLeft: '52px' }}>
          <Text variant="small" tone="muted">{d.question}</Text>
          {d.options.some((o) => o.card) && <DecisionCard d={d} />}
          {!d.answer && onAnswer ? (
            <AnswerForm d={d} onAnswer={onAnswer} change={false} />
          ) : (
            <ul style={{ margin: 0, paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              {d.options.map((o) => {
                const chosen = d.answer && String(d.answer.value) === String(o.value);
                const suggested = d.proposed && String(d.proposed.value) === String(o.value) && !o.refused;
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
              <GitHubLink href={d.followUp.url} style={{ color: 'inherit' }}>{d.followUp.label}</GitHubLink>
              {d.followUp.state === 'closed' ? ' (closed: done).' : d.followUp.state === 'open' ? ' (open: the code does not follow this answer yet).' : '.'}
            </Text>
          )}
          {d.answer?.said && <Text variant="small" tone="muted">In their words: “{d.answer.said.text}”</Text>}
          {!d.answer && d.proposed?.why && <Text variant="small" tone="muted">{d.proposed.by}'s reason: {d.proposed.why}</Text>}
          {d.verify && <Text variant="small" tone="muted">Verify: {d.verify}</Text>}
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
