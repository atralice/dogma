// The marked block that onboarding adds to AGENTS.md or CLAUDE.md. It points agents to the map,
// control, the decisions and the proof loop. Text outside the markers is never touched.

import { proposalSteps } from './control.js';
import { PRODUCT_CALLS } from './product-calls.js';

/** Where npx fetches the latest CLI from. */
export const PACKAGE_SPEC = 'github:atralice/appmap';
export const DEFAULT_CLI = `npx -y ${PACKAGE_SPEC}`;
/** `map init` copies the CLI into the repo here, so agents and the hook run it with no network (D-57). */
export const LOCAL_CLI_PATH = '.map/bin/map.mjs';
export const LOCAL_CLI = `node ${LOCAL_CLI_PATH}`;

/** The one prompt a developer pastes into their agent to onboard a repo. Needs only `gh`, no AppMap install. */
export const ONBOARD_PROMPT =
  "Set up AppMap in this repo. Read the onboarding skill with `gh api repos/atralice/appmap/contents/skills/appmap-onboard/SKILL.md -H 'Accept: application/vnd.github.raw'` and follow it.";
export const AGENTS_START = '<!-- appmap:start -->';
export const AGENTS_END = '<!-- appmap:end -->';

// A decision named to a person carries its title and answer (D-50); a question to a person carries its options (D-59).
// With `blueprint`, the block is for a repo that keeps its plans and decisions on the blueprint (D-78).
export function agentsBlock(cli: string = DEFAULT_CLI, blueprint = false): string {
  const answers = blueprint
    ? 'The stakeholder answers on the blueprint. Only a proposal that is hard to reverse waits for the answer before the merge.'
    : 'The stakeholder answers each proposal before the merge.';
  const log = blueprint
    ? 'the `decisions/` folder of the blueprint is a log of questions and answers (ids like D-12), and its `plans/` folder holds the plans. The blueprint is a branch of its own, apart from the code: `map blueprint` makes a folder for it and prints the path. When the work follows a plan of the blueprint, add the line `Plan: <file name of the plan>` to the pull request description, for example `Plan: 007-search`.'
    : '`.map/decisions/` is a log of questions and answers (ids like D-12).';
  return `${AGENTS_START}
## AppMap

This repo has an AppMap in \`.map/\`. It is an index of the code. The code is the documentation.
Run map commands with \`${cli} <command>\`. If you cannot run them, read the YAML files in \`.map/\`.

Find the code as you always do: search it and read it. Then:
1. Before you change files, run \`map check <file>...\`. It shows who decides the files.
   - REFUSE: do not change the files. Tell the developer.
   - ASK: do not stop. The stakeholder decides this area. Make your best call, continue, and record each product call that you make there as a proposal (see Decisions). ${answers}
   - GO: continue.
2. Read the always-ask list in the check. A change that does one of those things is a critical call: record it as a proposal, as for ASK.

Never print, copy or write secret values. Refer to environment variables by name only.

Decisions: ${log} A one-line comment in the code names the decision that the code follows, for example \`// A step names a node (D-42)\`. An answered decision is a rule; an open question is not. Do not change the behavior that an answered decision sets without saying so: record a new decision with \`supersedes: <old uid>\`. When one change ends several decisions, for example when it removes a feature, record one decision with \`supersedes: [<uid>, <uid>]\`. When your code follows a decision, add such a comment there. Never edit the answer in a decision file. Never write a reason that a person did not give. Do not record a proposal for a change that does not change behavior and is easy to reverse, for example when you remove code that nothing uses. Write it in the proof. Name a decision to a person with its id, title and answer in one line, never with a bare id. When you ask a person to answer a proposal, the person must be able to answer from your message alone: give the question in plain words, each option with what it changes in this app, and your recommendation with its reason. ${PRODUCT_CALLS} When you make a product call that a person owns, or when the code cannot answer a product question, do this. ${proposalSteps(blueprint)} The proposal goes to the person who decides that area. Only a person (or Jev) gives an \`answer\`. An answer with \`follow_up\` links the ticket for its code change: while that ticket is open, the code may not follow the answer yet.

Proof: every change that you finish must have a proof bundle. Run \`map proof <part>...\` to get the template. Put it in the pull request description, not in the repo. It has three parts: a plain summary for a person who does not read code (in English), the proof bundle, and a usage summary (each agent session with start and end times, tokens, agent time and step-ins). \`map proof\` fills in the usage table from the session transcripts. Paste that table as it is: never retype it, and never write unknown over a number. Only when it has no rows (a tool without transcripts), fill in the row and write unknown for what your tool does not give. Attach screenshots with \`gh pr create --attach\` or \`gh pr comment --attach\`. When proof is missing, say so and say why.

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
