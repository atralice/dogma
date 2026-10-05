'use client';

import { CopyButton, LinkButton, Text } from '@appmap/ui';
import { claudeCliLink, claudeDesktopLink, CLI_PROMPT_LIMIT, DESKTOP_PROMPT_LIMIT } from '@/lib/map-edits';
import { HandToAgent } from './HandToAgent';

/** Hands a prompt to an agent: open it in Claude Code or the desktop app, or copy it. The prompt can be read first. */
export function PromptActions({ repo, prompt, primary = true }: { repo: string; prompt: string; primary?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {prompt.length <= CLI_PROMPT_LIMIT && (
          <LinkButton href={claudeCliLink(repo, prompt)} size="sm" variant={primary ? 'primary' : 'secondary'}>Open in Claude Code</LinkButton>
        )}
        {prompt.length <= DESKTOP_PROMPT_LIMIT && <LinkButton href={claudeDesktopLink(prompt)} size="sm">Open in Claude desktop</LinkButton>}
        <CopyButton text={prompt} label="Copy prompt" size="sm" />
        <HandToAgent prompt={prompt} />
      </div>
      <details>
        <summary style={{ cursor: 'pointer' }}><Text variant="small" tone="muted">Show the prompt</Text></summary>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: '12px', margin: '8px 0 0' }}>{prompt}</pre>
      </details>
    </div>
  );
}
