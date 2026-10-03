// The marked block that onboarding adds to AGENTS.md or CLAUDE.md. It points agents to the map,
// control, the tool catalog and the proof loop. Text outside the markers is never touched.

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
   - ASK: stop and ask the developer. The stakeholder decides this area. Continue only after the developer records the answer.
   - GO: continue.
3. Read the always-ask list. If the change does one of those things, stop and ask the developer.

Tools: \`.map/tools.yaml\` lists the tools. Use only tools with \`status: granted\` and \`who: agents\`. Run \`map doctor\` to see which tools are ready on this machine. In a fresh worktree, run the granted setup tool first. Never print, copy or write secret values. Refer to environment variables by name only.

Decisions: \`.map/decisions/\` is a log of what people decided. Run \`map decisions\` for the current ones. Read the decisions in the pack before you change a behavior. Never edit a decision: add a new one with \`supersedes: <old id>\`. Never write a reason for a behavior that a person did not give. If the code cannot answer a question, ask the developer, and record the answer as a decision with who and when. To record a choice that you made yourself, add a decision with \`who: <your agent id in people>\` and \`status: proposed\`. A proposed decision is a question for a person, not a rule.

Proof: every change that you finish must have a proof bundle. Run \`map proof <part>...\` to get the template. Put the bundle in the pull request description. Attach screenshots with \`gh pr create --attach\` or \`gh pr comment --attach\`. When proof is missing, say so and say why.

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
