'use client';

import { useState } from 'react';
import { Button, Checkbox, ChoiceGroup, Text, TextInput } from '@appmap/ui';
import type { AnswerInput } from '@/lib/answers';
import type { BranchDecision } from '@/lib/branch-inbox';
import { PromptActions } from './PromptActions';
import { GitHubLink } from './RepoLinks';

export type AnswerResult = { ok: true; url: string } | { ok: false; error: string };
/** The server action that posts an answer (`answerOnBranch`). The page passes it, so this file imports no server code. */
export type AnswerAction = (owner: string, repo: string, pr: number, uid: string, input: AnswerInput) => Promise<AnswerResult>;

/**
 * Answer a decision on a branch (spec 6c): pick an option, or refuse the suggested one with a reason. AppMap posts the
 * answer on the pull request as a review comment; the agent writes it into the decision file.
 */
export function BranchAnswerForm({ owner, repo, pr, d, answer }: { owner: string; repo: string; pr: number; d: BranchDecision; answer: AnswerAction }) {
  const [value, setValue] = useState<string | number | undefined>(undefined);
  const [why, setWhy] = useState('');
  const [refuse, setRefuse] = useState(false);
  const [state, setState] = useState<{ busy?: boolean; error?: string; url?: string }>({});
  const suggested = d.proposed && !d.options.some((o) => o.refused && String(o.value) === String(d.proposed!.value)) ? d.proposed : undefined;
  const ready = refuse ? why.trim().length > 0 : value !== undefined;

  if (state.url) {
    return (
      <Text variant="small" tone="muted" role="status">
        Posted on <GitHubLink href={state.url} style={{ color: 'inherit' }}>#{pr}</GitHubLink>. The developer sends it to their agent, which writes it into the decision file.
      </Text>
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <ChoiceGroup
        aria-label={`Answer ${d.id}`}
        value={value}
        onChange={setValue}
        options={d.options.map((o) => ({
          value: o.value,
          label: o.label,
          disabled: (refuse && String(o.value) === String(suggested?.value)) || !!o.refused,
          meta: suggested && String(suggested.value) === String(o.value) ? `suggested by ${suggested.by}` : o.refused ? 'refused' : undefined,
        }))}
      />
      {suggested && (
        <Checkbox
          label={`Refuse the suggestion (${suggested.label})`}
          checked={refuse}
          onChange={(e) => {
            setRefuse(e.target.checked);
            if (e.target.checked && String(value) === String(suggested.value)) setValue(undefined);
          }}
        />
      )}
      <TextInput
        value={why}
        onChange={(e) => setWhy(e.target.value)}
        placeholder={refuse ? 'Why you refuse it, in your words (needed)' : 'Your reason, in your words (optional)'}
        aria-label="Your reason"
      />
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <Button
          size="sm"
          variant="primary"
          disabled={!ready || state.busy}
          onClick={async () => {
            setState({ busy: true });
            const res = await answer(owner, repo, pr, d.uid, { value, why, refuse });
            // The page shows the posted answer from GitHub on the next load; until then, this note says it is posted.
            setState(res.ok ? { url: res.url } : { error: res.error });
          }}
        >
          {state.busy ? 'Posting…' : refuse && value === undefined ? 'Refuse' : 'Answer'}
        </Button>
        <Text variant="small" tone="faint">AppMap posts it on #{pr} as a review comment.</Text>
      </div>
      {state.error && <Text variant="small" tone="crit" role="alert">{state.error}</Text>}
    </div>
  );
}

/** An answer AppMap posted that the agent has not written yet. */
export function PostedLine({ d }: { d: BranchDecision }) {
  if (!d.posted) return null;
  const p = d.posted;
  return (
    <Text variant="small" tone="muted" as="p">
      {p.name} answered on {p.at}
      {p.label ? `: ${p.label}` : ''}
      {p.refused ? `${p.label ? '; ' : ': '}refused "${p.refused.label}" (${p.refused.why})` : ''}. Waiting for the agent to write it into the decision file.
    </Text>
  );
}

/** "Send to your agent": the after-review prompt of one pull request. */
export function SendToAgent({ repo, prompt }: { repo: string; prompt: string }) {
  return <PromptActions repo={repo} prompt={prompt} label="After-review prompt" />;
}
