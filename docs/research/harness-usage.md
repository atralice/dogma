# #128: what each harness exposes for usage tracking

Checked on this machine on 2026-10-12, plus official docs. Three of the four harnesses are installed here: Claude Code 2.1.296, Grok Build 1.0.46 and the Cursor app 3.23.12. Codex is not installed. All four have session hooks, and none of the hook payloads carries token counts. Tokens come from a second source for each harness. Claude Code has a JSONL transcript, which AppMap's plugin reads today. Grok Build has a supported `grok usage <id>` command. Codex has a rollout JSONL (docs only). The Cursor IDE has no local source that is easy to read: its agent transcripts here have no tokens and no timestamps. The issue already has a long research comment (2026-10-06, "Hooks time sessions, logs count tokens"). This file checks that comment on this machine and keeps only what the four harnesses need. Privacy rule: I listed file names, formats and JSON key names only. I printed no values, prompts or code.

Legend: **here** = checked on this machine; **docs** = from the official docs (URL given); **#128** = from the research comment on the issue, not checked again; **unknown** = could not check.

## Installed here

| Harness | Binary | Home dir | Status |
|---|---|---|---|
| Claude Code | `claude` 2.1.296 (through a cmux shim) | `~/.claude/` (32 project dirs, 94 session `*.jsonl`) | installed (here) |
| Codex | `codex` is only a cmux shim. `codex --version` gives "codex not found in PATH" | no `~/.codex` | **not installed** (here) |
| Cursor | `/Applications/Cursor.app` 3.23.12. No `cursor` or `cursor-agent` on PATH | `~/.cursor/` (`cli-config.json`, `agent-cli-state.json`, `projects/`, `ai-tracking/ai-code-tracking.db`). There is no `~/.cursor/hooks.json` | IDE installed. CLI binary not on PATH (here) |
| Grok Build | `grok` 1.0.46 (stable) | `~/.grok/` (`sessions/`, `hooks/`, `docs/user-guide/`) | installed (here) |

Note: `agent` on PATH is a symlink to the Grok binary (`~/.grok/bin/agent`). The Cursor CLI also installs a command named `agent`, so these two names can conflict (here).

## What each harness exposes

| | Claude Code | Codex | Cursor (IDE) | Grok Build |
|---|---|---|---|---|
| **Hooks** | About 33 events. AppMap uses SessionStart, SessionEnd, Stop, Notification, PermissionRequest and PreToolUse. The payload has `session_id`, `transcript_path`, `cwd` and `hook_event_name`. It has no timestamp and no tokens (docs: https://code.claude.com/docs/en/hooks) | 12 events: SessionStart, SessionEnd, SubagentStart/Stop, PreToolUse, PermissionRequest, PostToolUse, Pre/PostCompact, UserPromptSubmit, Stop and Interrupt. The payload has `session_id`, `transcript_path`, `cwd`, `hook_event_name` and `model`. It has no tokens. SessionEnd times out after 1 s by default (3 s at most) (docs: https://learn.chatgpt.com/docs/hooks.md). The older `notify` setting sends prompt text, so do not use it | 18 agent events, among them sessionStart, sessionEnd, postToolUse, stop and preCompact. The payload has `conversation_id`, `model`, `transcript_path`, `workspace_roots` and `user_email` (drop or hash `user_email`). `sessionEnd` has `duration_ms` and `final_status`. Only `preCompact` has a token count (`context_tokens`). The docs do not say if the CLI runs agent hooks (docs: https://cursor.com/docs/agent/hooks) | 15 events: SessionStart, UserPromptSubmit, Pre/PostToolUse, PostToolUseFailure, PermissionDenied, Stop, StopFailure, StopCancelled, Notification, SubagentStart/Stop, Pre/PostCompact and SessionEnd. The payload has camelCase `sessionId`, `cwd`, `workspaceRoot`, `timestamp` and `promptId`. It also has `hook_event_name` with Claude's PascalCase value. Grok also reads hooks from `~/.claude/settings.json`, `<project>/.claude/settings.json` and `.cursor/hooks.json`. Project hooks need folder trust (here: `~/.grok/docs/user-guide/10-hooks.md`) |
| **Local session log** | `~/.claude/projects/<cwd-slug>/<session-id>.jsonl`, plus `<session>/subagents/*.jsonl` (here). Anthropic calls the format internal (docs: https://code.claude.com/docs/en/sessions) | `~/.codex/sessions/YYYY/MM/DD/rollout-<ts>-<uuid>.jsonl` (#128, https://ccusage.com/guide/codex/). Unknown here | `~/.cursor/projects/<path-slug>/agent-transcripts/<id>.jsonl`, 2 files (here). Keys: `role`, `type`, `status` and `message.content[]`. The files have **no token fields and no timestamps**, and they hold full text (here). The IDE store is `state.vscdb` in `~/Library/Application Support/Cursor/User/globalStorage/` (about 3.5 MB here). It is undocumented (#128) | `~/.grok/sessions/<cwd>/<id>/`, 4 dirs (here). `usage.json` and `signals.json` hold counts only. `chat_history.jsonl`, `updates.jsonl`, `system_prompt.txt` and `summary.json` hold text, so never read them (here) |
| **Token counts** | Each assistant entry has `message.usage` with `input_tokens`, `output_tokens`, `cache_creation_input_tokens` and `cache_read_input_tokens` (here). Several entries can share one `message.id`, so count each id once (#128) | `event_msg` `token_count` lines give cumulative `total_token_usage` and per-request `last_token_usage`. OpenAI-style input includes the cached tokens (#128, https://github.com/openai/codex/blob/main/codex-rs/protocol/src/protocol.rs) | No local source found (here). The Admin API gives per-call events for a team, not per session (docs: https://cursor.com/docs/account/teams/admin-api) | `grok usage <session-id>` prints JSON. The docs say "use this instead of reading session files". `usage.json` has `session` and `turns[]` with `inputTokens`, `outputTokens`, `cachedReadTokens`, `cacheCreationTokens`, `reasoningTokens`, `totalTokens`, `modelCalls`, `costUsdTicks` and `turnCount` (here: `17-sessions.md` and the key names of one file) |
| **Session start/end** | SessionStart (`source`: startup, resume, clear, compact, fork) and SessionEnd. SessionEnd has a 1.5 s budget (#128). Each transcript entry has a `timestamp` (here) | SessionStart and SessionEnd hooks (docs). The rollout `session_meta` line (#128) | sessionStart and sessionEnd with `duration_ms` (docs). The local transcript has no times (here) | SessionStart and SessionEnd hooks. `signals.json` has `sessionDurationSeconds`. Each turn in `usage.json` has `endedAt` (here) |
| **Model name** | `message.model` on each assistant entry (here) | `model` in the hook payload (docs) | `model` and `model_id` in the hook payload (docs) | `primaryModelId` and `modelUsage` in `usage.json`. `signals.json` has `modelsUsed` (here) |
| **Branch / repo** | `gitBranch` and `cwd` on each entry (here). Also the hook's `cwd` and git | `session_meta.git`, recorded at session start only (#128) | `workspace_roots`, then git | hook `cwd` and git. `summary.json` has git fields, but that file also holds text (#128) |

## What AppMap's plugin does today (cli/src/usage.ts, hooks/hooks.json)

- The hooks SessionStart, SessionEnd, Stop, Notification (permission prompts only) and PermissionRequest run `map usage`. The timeout is 5 s and the command always exits 0 and prints nothing.
- An event has `kind`, `repo` (or a `folder` hash outside a repo), `session` (a sha256 hash of the session id), `at` and `ticket` (from a branch such as `claude/43-...`). It also has `tokens`, `input`, `output`, `cacheWrite`, `cacheRead`, `ms` and `harness`. These are counts and times only.
- Tokens and `ms` come from the Claude transcript only, deduped by `message.id`. They are only read when `harness === 'claude-code'`.
- `hookPayload()` already accepts camelCase keys (`sessionId`, `hookEventName`), and `map usage --harness <id>` exists. So another harness's hook can send session times today, but not tokens.
- Events go to the `map connect` companion when it runs. Otherwise they go to `APPMAP_URL/api/usage`, with a 2 s timeout.
- Reports come from every repo, with no `.map/` filter.
- Two risks to check:
  1. Claude's SessionEnd budget (1.5 s, from #128) is shorter than the 2 s send timeout plus the time to read the transcript. Some session-end events can get lost. Not checked here.
  2. In this repo, `.claude/settings.json` only has the PreToolUse control hook. The usage hooks are in the plugin's `hooks.json`. Grok reads `.claude/settings.json`, so it runs the control hook here. It is **unknown** if Grok loads Claude Code plugin hooks, so it may send no usage events.

## The issue's open questions

1. **What each harness exposes.** See the table. Grok Build is no longer unknown: it has the best supported content-free token source of the four (`grok usage`).
2. **Hooks, logs, or both, per harness.** Recommendation: hooks give session times for all four, and one token source per harness. Never add two token sources together for one session.
   - Claude Code: hooks plus the transcript (no change).
   - Grok Build: hooks plus `grok usage <sessionId>` at Stop or SessionEnd. Do not read `usage.json` directly.
   - Codex: hooks plus the last cumulative `token_count` in the rollout file (`transcript_path`). Check this on a real install first.
   - Cursor IDE: hooks only, for session start and end, `duration_ms` and permission asks. Tokens stay unknown. Do not parse `state.vscdb`: it is undocumented and very large on some machines (#128).
3. **A product of its own, or a part of AppMap that also works with no `.map/`.** Recommendation: a part of AppMap. The plugin already reports from repos with no `.map/` (`folder` hash), and the collector, the companion and the Measure views exist. A new product adds a second install and a second place to look. This is a person's call: record it as a proposal, not as a rule.
4. **Which repos it reports from.** Today it reports from every repo (usage.ts, #127). Recommendation: keep this. An opt-in list is a new setting, and the project prefers zero-config. This is also a person's call.

## Recommended next step

Add Grok Build tokens, because Grok is installed here and has a supported contract:
1. Check on this machine that a Grok session runs the AppMap usage hooks. Is the Claude plugin loaded, or does `~/.grok/hooks/appmap.json` have to run `map usage --harness grok-build`?
2. In `map usage`, when the harness is `grok-build` and the kind is stop or session-end, run `grok usage <sessionId>` and map its session totals to `input`, `output`, `cacheRead` and `cacheWrite`. Read counts only.
3. Check how Grok counts input (with or without the cache) before you add it to the Claude numbers.

Then write the Codex part when Codex is installed. Leave Cursor tokens as unknown.

## Status (2026-10-12): Grok Build tokens

Done in the step above. `map usage --harness grok-build` runs `grok usage -- <session id>` at each Stop, with a 1.5 s limit; each Stop sends the totals so far, so SessionEnd never waits on it. It sends counts only: Grok's input includes its cache reads and writes, so they are taken out, and input means the same as for Claude Code. Each turn has an end time and tokens by model, so the tokens also split by workflow step and model (#107). A turn that spans steps counts in the step where it ended. The SessionStart hook keeps the start of the session (a hash and a time in the git directory), so a step mark from an earlier session does not count. There is no agent time yet.

To turn it on, make `~/.grok/hooks/appmap.json`. Global hooks need no trust:

```json
{
  "hooks": {
    "SessionStart": [{ "hooks": [{ "type": "command", "command": "npx -y github:atralice/appmap usage --harness grok-build" }] }],
    "Stop": [{ "hooks": [{ "type": "command", "command": "npx -y github:atralice/appmap usage --harness grok-build" }] }],
    "SessionEnd": [{ "hooks": [{ "type": "command", "command": "npx -y github:atralice/appmap usage --harness grok-build" }] }]
  }
}
```

Still open: Codex (not installed here) and Cursor (no local token source).
