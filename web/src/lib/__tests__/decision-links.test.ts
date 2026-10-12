import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { decisionLinksLine } from '@appmap/core/prompts';
import { PromptActions } from '../../app/r/[owner]/[repo]/PromptActions';
import { RepoLinks } from '../../app/r/[owner]/[repo]/RepoLinks';
import { CLI_PROMPT_LIMIT } from '../map-edits';

test('decision links - each prompt ends with the production address of the decision pages (#147)', () => {
  const base = 'https://appmap.example/r/o/r';
  const html = renderToStaticMarkup(createElement(RepoLinks, { production: base, children: createElement(PromptActions, { repo: 'o/r', prompt: 'Do it.' }) }));
  assert.ok(html.includes('Do it.\n\nDecisions have pages in AppMap: https://appmap.example/r/o/r/decisions/&lt;uid&gt;'));
  assert.ok(decisionLinksLine(base).includes('list the decisions that you applied and the ones that you recorded, as links'));
  // No production address known (local): the prompt is as built.
  assert.ok(!renderToStaticMarkup(createElement(PromptActions, { repo: 'o/r', prompt: 'Do it.' })).includes('Decisions have pages'));
  // The line never costs the Claude Code link, and an empty prompt stays empty.
  const near = renderToStaticMarkup(createElement(RepoLinks, { production: base, children: createElement(PromptActions, { repo: 'o/r', prompt: 'x'.repeat(CLI_PROMPT_LIMIT - 10) }) }));
  assert.ok(!near.includes('Decisions have pages') && near.includes('Open in Claude Code'));
  assert.ok(!renderToStaticMarkup(createElement(RepoLinks, { production: base, children: createElement(PromptActions, { repo: 'o/r', prompt: '' }) })).includes('Decisions have pages'));
});
