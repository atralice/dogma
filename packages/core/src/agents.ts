// The marked block that onboarding adds to AGENTS.md or CLAUDE.md. It points agents to the map,
// control, the tool catalog and the proof loop. Text outside the markers is never touched.

import { PROPOSAL_STEPS } from './control.js';
import { IMPORTANT_TICKET_TEXT } from './prompts.js';

export const DEFAULT_CLI = 'npx -y github:atralice/appmap';

/** The one prompt a developer pastes into their agent to onboard a repo. Needs only `gh`, no AppMap install. */
export const ONBOARD_PROMPT =
  "Set up AppMap in this repo. Read the onboarding skill with `gh api repos/atralice/appmap/contents/skills/appmap-onboard/SKILL.md -H 'Accept: application/vnd.github.raw'` and follow it.";
export const AGENTS_START = '<!-- appmap:start -->';
export const AGENTS_END = '<!-- appmap:end -->';

export function agentsBlock(cli: string = DEFAULT_CLI): string {
  return `${AGENTS_START}
## AppMap

This repo has an AppMap in \`.map/\`. It is an index of the code. The code is the documentation.
Run map commands with \`${cli} <command>\`. If you cannot run them, read the YAML files in \`.map/\`.

Before you start a task:
1. Run \`map pack\` to see all parts. Find the part that the task is about. Then run \`map pack <id>\`.
2. Before you change files, run \`map check <file>...\`.
   - REFUSE: do not change the files. Tell the developer.
   - ASK: do not stop. The stakeholder decides this area. Make your best call, continue, and record each call that you make there as a proposal (see Decisions). The stakeholder answers each proposal before the merge.
   - GO: continue.
3. Read the always-ask list. A change that does one of those things is a critical call: record it as a proposal, as for ASK.
4. Only on an important ticket, stop and ask the developer before a critical call (ASK, or the always-ask list). Your work prompt then says "${IMPORTANT_TICKET_TEXT} #<ticket>".

Tools: \`.map/tools.yaml\` lists the tools. Use only tools with \`status: granted\` and \`who: agents\`. Run \`map doctor\` to see which tools are ready on this machine. In a fresh worktree, run the granted setup tool first. Never print, copy or write secret values. Refer to environment variables by name only.

Decisions: \`.map/decisions/\` is a log of questions and answers (ids like D-12). Run \`map decisions\` to see open questions and current answers. Read the decisions in the pack before you change a behavior: an answered decision is a rule; an open one is not. Never change an answer: add a new decision with \`supersedes: <old uid>\`. Never write a reason that a person did not give. Do not record a proposal for a change that does not change behavior and is easy to reverse, for example when you remove code that nothing uses. Write it in the proof. When you make a call that a person owns, or when the code cannot answer a question, do this. ${PROPOSAL_STEPS} The proposal goes to the person who decides that area. Only a person (or Jev) gives an \`answer\`. An answer with \`follow_up\` links the ticket for its code change: while that ticket is open, the code may not follow the answer yet.

Proof: every change that you finish must have a proof bundle. Run \`map proof <part>...\` to get the template. Put it in the pull request description, not in the repo. It has three parts: a plain summary for a person who does not read code (in English), the proof bundle, and a usage summary (each agent session with start and end times, tokens, agent time and step-ins; write unknown for what your tool does not give). Attach screenshots with \`gh pr create --attach\` or \`gh pr comment --attach\`. When proof is missing, say so and say why.

Map text: write \`.map/\` text in ASD-STE100 Simplified Technical English. Run \`map validate\` after you change \`.map/\`.
${AGENTS_END}`;
}

/** `content` with the block replaced, or appended when it has none. */
export function upsertAgentsBlock(content: string, block: string): string {
  const start = content.indexOf(AGENTS_START);
  const end = content.indexOf(AGENTS_END);
  if (start !== -1 && end > start) {
    return content.slice(0, start) + block + content.slice(end + AGENTS_END.length);
  }
  if (content.trim() === '') return `${block}\n`;
  return `${content.replace(/\s*$/, '')}\n\n${block}\n`;
}
