import { createInterface } from 'readline';
import { relative, resolve, sep } from 'path';
import {
  answerLabel,
  answerOptions,
  assigneeFor,
  checkFiles,
  compareDecisionIds,
  controlFor,
  deciderLabel,
  formatCheck,
  formatIndex,
  formatPack,
  index as coreIndex,
  pack as corePack,
  personName,
  proofTemplate,
  reduceMapDecisions,
  type AppMap,
  type Decision,
} from '@appmap/core';
import { load } from './cli-adapter.js';
import { buildProposal, writeProposal, type ProposalInput } from './propose.js';
import { VERSION } from './version.js';

// The AppMap MCP server (spec 5i), for the plugin: `map mcp` speaks MCP over stdio (one JSON-RPC message per line).
// It reads the map on disk for each call, and it writes proposals only, as an agent does by hand. Plain files stay the
// source of truth: an agent with no plugin does the same with the CLI.

interface Tool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run(args: any, ctx: { map: AppMap; root: string; cwd: string }): string;
}

const str = (description: string) => ({ type: 'string', description });

/** A decision card as text (spec 6c): each option with its tradeoffs; the recommendation is marked. */
export function decisionCardText(map: AppMap, d: Decision): string {
  const lines = [`## ${d.id} ${d.title}`, d.question.instructions, `Scope: ${d.scope}. ${personName(map, assigneeFor(map, d))} answers it.`];
  for (const { value: v, label } of answerOptions(d)) {
    const value = String(v);
    const card = d.options?.[value];
    const tags = [d.proposed && String(d.proposed.value) === value ? `recommended by ${personName(map, d.proposed.by)}` : '', d.refused?.some(r => String(r.value) === value) ? 'refused' : ''].filter(Boolean);
    lines.push(`- **${value}**: ${label}${tags.length ? ` (${tags.join(', ')})` : ''}`);
    if (card) {
      lines.push(`  Gain: ${card.gain}`, `  Cost: ${card.cost}`, `  Pick it when: ${card.when}`, `  Example: ${card.example}`, `  Cost to reverse: ${card.reverse.cost}. ${card.reverse.why}`);
    }
  }
  if (d.proposed?.why) lines.push(`Reason for the recommendation: ${d.proposed.why}`);
  if (d.answer) lines.push(`Answer: ${answerLabel(d, d.answer.value)} (${personName(map, d.answer.by)}, ${d.answer.at})`);
  return lines.join('\n');
}

export const TOOLS: Tool[] = [
  {
    name: 'get_pack',
    description: 'The compact pack of one part, module or flow (code pointers, control, always-ask, tools, proof, decisions). With no target: every part and module, one line each.',
    inputSchema: { type: 'object', properties: { target: str('feature:<id>, surface:<id>, module:<id>, flow:<id>, or a bare id. Leave out for the index.') } },
    run: ({ target }, { map }) => (target ? formatPack(map, corePack(map, target)) : formatIndex(map, coreIndex(map))),
  },
  {
    name: 'list_decisions',
    description: 'The decisions that wait for an answer (open questions and proposals), each as a decision card with the tradeoffs of each option.',
    inputSchema: { type: 'object', properties: { for: str('Only those that this person id answers.') } },
    run: (args, { map }) => {
      const open = reduceMapDecisions(map).current.filter(d => !d.answer && (!args.for || assigneeFor(map, d) === args.for)).sort((a, b) => compareDecisionIds(a.id, b.id));
      return open.length ? open.map(d => decisionCardText(map, d)).join('\n\n') : 'No decision waits for an answer.';
    },
  },
  {
    name: 'propose_decision',
    description:
      'Record a call that a person owns as a proposal: a new .map/decisions/<uid>.yaml with proposed and no answer. Only a person answers. Give every option, also the ones you did not choose, and a decision card for each.',
    inputSchema: {
      type: 'object',
      required: ['title', 'question', 'scope', 'by', 'value', 'why'],
      properties: {
        title: str('A short name.'),
        question: {
          description:
            'The question, complete enough to answer on its own: its text (question.instructions in the decision file). The question object of the file, { type, instructions, criteria }, works too.',
          anyOf: [{ type: 'string' }, { type: 'object', required: ['instructions'], properties: { type: { type: 'string', enum: ['choice', 'noul', 'score'] }, instructions: { type: 'string' }, criteria: {} } }],
        },
        type: { type: 'string', enum: ['choice', 'noul', 'score'], description: 'Left out when the question object has it.' },
        criteria: { description: 'choice: { "<option id>": "<description>" }. score: levels, lowest first.' },
        scope: str('global, or feature:<id>, surface:<id>, module:<id>, flow:<id>, role:<id>.'),
        by: str('Your agent id from people in .map/appmap.yaml.'),
        value: { description: 'The option you recommend.' },
        why: str('Why you recommend it.'),
        options: { type: 'object', description: '<option id>: { gain, cost, when, example, reverse: { cost: easy | some-work | hard, why } }' },
        ticket: str('The ticket that raised it: 43, or ENG-123. The id is then D-<ticket>-<n>.'),
        raised_in: str('The URL of that ticket.'),
        supersedes: str('The uid of an answered decision that the change goes against.'),
      },
    },
    run: (args: ProposalInput, { map, root }) => {
      const d = buildProposal(map, args, new Date().toISOString().slice(0, 10));
      if ('errors' in d) throw new Error(d.errors.join('\n'));
      const { file, errors } = writeProposal(root, map, d);
      return errors.length
        ? `Wrote ${file} (${d.id}), but map validate reports:\n${errors.join('\n')}\nFix the file.`
        : `Wrote ${file}: ${d.id} ${d.title}, proposed: ${answerLabel(d, d.proposed!.value)}. The person who decides answers it before the merge.`;
    },
  },
  {
    name: 'check_files',
    description: 'Before a change: GO, ASK (continue, and record each call that a person owns as a proposal) or REFUSE (do not change the files), for each file.',
    inputSchema: { type: 'object', required: ['files'], properties: { files: { type: 'array', items: { type: 'string' }, description: 'Paths, relative to the repo or to the working directory.' } } },
    run: ({ files }, { map, root, cwd }) => {
      if (!Array.isArray(files) || files.length === 0) throw new Error('files: give at least one path.');
      return formatCheck(map, checkFiles(map, files.map((f: string) => relative(root, resolve(cwd, f)).split(sep).join('/'))));
    },
  },
  {
    name: 'get_control',
    description: 'Who decides a path, part or module, and whether it is critical: the control that applies to it.',
    inputSchema: { type: 'object', required: ['path'], properties: { path: str('A file path, or a subject such as feature:sign-in or module:core.') } },
    run: ({ path }, { map, root, cwd }) => {
      if (/^(feature|surface|module|flow|role):/.test(path)) {
        const c = controlFor(map, path);
        return `${path}: ${c.critical ? `critical. ${deciderLabel(map, c.decides)} decides.` : `not critical. ${deciderLabel(map, 'developer')} decides.`}${c.marks.length ? ` Marks: ${c.marks.map(m => m.subject).join(', ')}.` : ''}`;
      }
      return formatCheck(map, checkFiles(map, [relative(root, resolve(cwd, path)).split(sep).join('/')]));
    },
  },
  {
    name: 'get_proof_template',
    description: 'The pull request description template for a change to these parts: the plain summary, the proof bundle and the usage summary.',
    inputSchema: { type: 'object', properties: { targets: { type: 'array', items: { type: 'string' }, description: 'Parts and modules that the change touches. Leave out for a map-only change.' } } },
    run: ({ targets }, { map }) => proofTemplate(map, Array.isArray(targets) ? targets : []),
  },
];

type Message = { jsonrpc: '2.0'; id?: number | string | null; method?: string; params?: any };

/** Answers one JSON-RPC message; null for a notification. */
export async function handle(msg: Message, cwd: string): Promise<object | null> {
  const reply = (result: unknown) => ({ jsonrpc: '2.0', id: msg.id ?? null, result });
  const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: msg.id ?? null, error: { code, message } });
  if (msg.id === undefined || msg.id === null) return null;
  switch (msg.method) {
    case 'initialize':
      return reply({
        protocolVersion: msg.params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'appmap', version: VERSION },
        instructions: 'AppMap: the map of this repo (.map/). Check files against control before you change them, and record calls that a person owns as proposals. Decisions are in .map/decisions/, and comments in the code name them.',
      });
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case 'tools/call': {
      const tool = TOOLS.find(t => t.name === msg.params?.name);
      if (!tool) return fail(-32602, `Unknown tool: ${msg.params?.name}`);
      try {
        const { map, root } = await load(cwd);
        return reply({ content: [{ type: 'text', text: tool.run(msg.params?.arguments ?? {}, { map, root, cwd }) }] });
      } catch (error) {
        return reply({ content: [{ type: 'text', text: `Error: ${error instanceof Error ? error.message : String(error)}` }], isError: true });
      }
    }
    default:
      return fail(-32601, `Method not found: ${msg.method}`);
  }
}

/** Runs the server on stdin and stdout until stdin closes. */
export async function serve(cwd: string): Promise<void> {
  const lines = createInterface({ input: process.stdin });
  for await (const line of lines) {
    if (!line.trim()) continue;
    let msg: Message;
    try {
      msg = JSON.parse(line);
    } catch {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`);
      continue;
    }
    const out = await handle(msg, cwd);
    if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
  }
}
