'use client';

import { useEffect, useState } from 'react';
import { Button, Callout, CheckboxGroup, CodeBlock, CopyButton, Field, LinkButton, Panel, PanelBody, PanelHeader, Select, Text, TextArea } from '@appmap/ui';
import type { FeatureView } from '@/lib/glance';
import { agentPrompt, ANSWER_LANGUAGES, askPrompt, changeRequest, type AnswerLanguage, type RepoRef } from '@/lib/feature-actions';
import { claudeCliLink, claudeDesktopLink, CLI_PROMPT_LIMIT, DESKTOP_PROMPT_LIMIT } from '@/lib/map-edits';

// The next step on a feature page (#38). AppMap runs no model: each action hands text to the person's agent or tracker.

type Action = 'ask' | 'suggest' | 'agent';
const ACTIONS: Array<{ id: Action; label: string }> = [
  { id: 'ask', label: 'Ask about this feature' },
  { id: 'suggest', label: 'Suggest a change' },
  { id: 'agent', label: 'Hand to an agent' },
];

const row = { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } as const;

/** Open the prompt in the developer's Claude, or copy it for any agent. */
function OpenInAgent({ repo, prompt, disabled }: { repo: string; prompt: string; disabled?: boolean }) {
  return (
    <div style={row}>
      {prompt.length <= CLI_PROMPT_LIMIT && (
        <LinkButton href={disabled ? undefined : claudeCliLink(repo, prompt)} aria-disabled={disabled} size="sm" variant="primary">Open in Claude Code</LinkButton>
      )}
      {prompt.length <= DESKTOP_PROMPT_LIMIT && (
        <LinkButton href={disabled ? undefined : claudeDesktopLink(prompt)} aria-disabled={disabled} size="sm">Open in Claude desktop</LinkButton>
      )}
      <CopyButton text={prompt} label="Copy prompt" size="sm" disabled={disabled} />
    </div>
  );
}

function ShowText({ label, text }: { label: string; text: string }) {
  return (
    <details>
      <summary style={{ cursor: 'pointer' }}><Text variant="small" tone="muted">{label}</Text></summary>
      <CodeBlock prompt={null} style={{ marginTop: '8px', whiteSpace: 'pre-wrap' }}>{text}</CodeBlock>
    </details>
  );
}

/** This browser's answer language, like the theme: a per-viewer setting, not shared. */
const LANG_KEY = 'appmap-answer-language';

function useAnswerLanguage(): [AnswerLanguage, (lang: AnswerLanguage) => void] {
  const [lang, setLang] = useState<AnswerLanguage>('auto');
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (ANSWER_LANGUAGES.some((l) => l.value === saved)) setLang(saved as AnswerLanguage);
    } catch {}
  }, []);
  const choose = (next: AnswerLanguage) => {
    setLang(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {}
  };
  return [lang, choose];
}

function Ask({ feature, repoRef: ref }: { feature: FeatureView; repoRef: RepoRef }) {
  const [question, setQuestion] = useState('');
  const [lang, setLang] = useAnswerLanguage();
  const prompt = askPrompt(feature, ref, question || '<your question>', lang);
  return (
    <>
      <Field label="Your question" hint="In your own words, in any language. For example: Why does it work this way? Who decides this? ¿Por qué funciona así?">
        {(p) => <TextArea {...p} rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} />}
      </Field>
      <Field label="Answer in" hint="This browser remembers your choice.">
        {(p) => <Select {...p} value={lang} onChange={(e) => setLang(e.target.value as AnswerLanguage)} options={ANSWER_LANGUAGES} />}
      </Field>
      <Text variant="small" tone="muted">Your agent answers in the repo, from this feature's map entry, its decisions and its code. AppMap does not run a model.</Text>
      <OpenInAgent repo={ref.repo} prompt={prompt} disabled={!question.trim()} />
      <ShowText label="Show the prompt" text={prompt} />
    </>
  );
}

function Suggest({ feature, repoRef: ref }: { feature: FeatureView; repoRef: RepoRef }) {
  const [text, setText] = useState('');
  const [against, setAgainst] = useState<string[]>([]);
  const rules = feature.decisions.filter((d) => d.answer);
  const request = changeRequest(feature, ref, text, against);
  const empty = !text.trim();
  return (
    <>
      <Field label="The change, in plain words" hint="What should be different, and why. The request goes to the developer with this feature's files, zones and decisions.">
        {(p) => <TextArea {...p} rows={4} value={text} onChange={(e) => setText(e.target.value)} />}
      </Field>
      {rules.length > 0 && (
        <CheckboxGroup
          legend="Does the change go against a decision? Mark each one."
          options={rules.map((d) => ({ value: d.uid, label: `${d.id} ${d.title}: ${d.answer!.label}` }))}
          value={against}
          onChange={setAgainst}
        />
      )}
      {request.contradicts.length > 0 && (
        <Callout tone="crit" title="This change contradicts a recorded decision" role="alert">
          {request.contradicts.map((d) => d.id).join(', ')}: the developer must ask the person who decides before anyone changes the code. The request says so.
        </Callout>
      )}
      {feature.control.critical && <Text variant="small" tone="muted">{feature.control.line}</Text>}
      <div style={row}>
        {request.url ? (
          <LinkButton href={empty ? undefined : request.url} aria-disabled={empty} target="_blank" rel="noreferrer" size="sm" variant="primary">Open as a GitHub issue</LinkButton>
        ) : (
          <Text variant="small" tone="muted">The request is too long for a link. Copy it into the tracker.</Text>
        )}
        <CopyButton text={`${request.title}\n\n${request.body}`} label="Copy request" size="sm" disabled={empty} />
      </div>
      <ShowText label="Show the request" text={`${request.title}\n\n${request.body}`} />
    </>
  );
}

function HandToAgent({ feature, repoRef: ref }: { feature: FeatureView; repoRef: RepoRef }) {
  const [task, setTask] = useState('');
  const prompt = agentPrompt(feature, ref, task);
  return (
    <>
      <Field label="Task (optional)" hint="The prompt holds the feature's files, critical zones and decisions. Add the task, or write it in your agent.">
        {(p) => <TextArea {...p} rows={3} value={task} onChange={(e) => setTask(e.target.value)} />}
      </Field>
      <OpenInAgent repo={ref.repo} prompt={prompt} />
      <ShowText label="Show the prompt" text={prompt} />
    </>
  );
}

export function FeatureActions({ feature, repo, name }: { feature: FeatureView; repo: string; name?: string }) {
  const [action, setAction] = useState<Action>('ask');
  const ref = { repo, name };
  return (
    <Panel style={{ marginBottom: '24px' }}>
      <PanelHeader title="Next step" />
      <PanelBody>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div role="group" aria-label="Feature actions" style={row}>
            {ACTIONS.map((a) => (
              <Button key={a.id} size="sm" variant={a.id === action ? 'primary' : 'secondary'} aria-pressed={a.id === action} onClick={() => setAction(a.id)}>
                {a.label}
              </Button>
            ))}
          </div>
          {action === 'ask' ? <Ask feature={feature} repoRef={ref} /> : action === 'suggest' ? <Suggest feature={feature} repoRef={ref} /> : <HandToAgent feature={feature} repoRef={ref} />}
        </div>
      </PanelBody>
    </Panel>
  );
}
