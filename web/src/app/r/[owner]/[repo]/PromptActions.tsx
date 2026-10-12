'use client';

import { useState } from 'react';
import { decisionLinksLine } from '@appmap/core/prompts';
import { CopyButton, Field, LinkButton, TextArea } from '@appmap/ui';
import { claudeCliLink, claudeDesktopLink, CLI_PROMPT_LIMIT, DESKTOP_PROMPT_LIMIT } from '@/lib/map-edits';
import { HandToAgent } from './HandToAgent';
import { useProductionBase } from './RepoLinks';

/**
 * Hands a prompt to an agent: open it in Claude Code or the desktop app, copy it, or hand it to a paired `map connect`.
 * The prompt shows in an editable box first (spec 5k2, refine before handoff). An edit is for this hand-off only: it is
 * not saved, and a new prompt starts from the template again.
 */
export function PromptActions({ repo, prompt, label = 'Prompt', primary = true, disabled, ticket, onUse }: {
  repo: string;
  prompt: string;
  /** The label of the box: a page with several prompts names each one. */
  label?: string;
  primary?: boolean;
  disabled?: boolean;
  /** The ticket of a hand-off, so the companion can follow its branch. */
  ticket?: number;
  /** Runs when the prompt leaves the page: an open, a copy or a hand-off. */
  onUse?: () => void;
}) {
  // Each prompt ends with where the decisions have their pages (#147), when the production address is known.
  // It is left out when it would make the prompt too long for the Claude Code link, and an empty prompt stays empty.
  const base = useProductionBase();
  const withLinks = base && prompt.trim() ? `${prompt}\n\n${decisionLinksLine(base)}` : prompt;
  const full = withLinks.length > CLI_PROMPT_LIMIT && prompt.length <= CLI_PROMPT_LIMIT ? prompt : withLinks;
  const [text, setText] = useState(full);
  // A new prompt (another ticket, another question) replaces the edits: render-time reset, no effect.
  const [from, setFrom] = useState(full);
  if (full !== from) {
    setFrom(full);
    setText(full);
  }
  const off = disabled || !text.trim();
  const use = off ? undefined : onUse;
  const cli = text.length <= CLI_PROMPT_LIMIT;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <Field label={label} hint="Change it for this hand-off if you want. Edits are not saved.">
        {(p) => <TextArea {...p} value={text} onChange={(e) => setText(e.target.value)} rows={8} style={{ fontSize: '12px', fontFamily: 'ui-monospace, monospace' }} />}
      </Field>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {cli && (
          <LinkButton href={off ? undefined : claudeCliLink(repo, text)} aria-disabled={off} size="sm" variant={primary ? 'primary' : 'secondary'} onClick={use}>Open in Claude Code</LinkButton>
        )}
        {text.length <= DESKTOP_PROMPT_LIMIT && (
          // Too long for the Claude Code link: the desktop app is the main way.
          <LinkButton href={off ? undefined : claudeDesktopLink(text)} aria-disabled={off} size="sm" variant={primary && !cli ? 'primary' : 'secondary'} onClick={use}>Open in Claude desktop</LinkButton>
        )}
        <CopyButton text={text} label="Copy prompt" size="sm" disabled={off} onCopy={use} />
        {!off && <span onClickCapture={use}><HandToAgent prompt={text} ticket={ticket} /></span>}
      </div>
    </div>
  );
}
