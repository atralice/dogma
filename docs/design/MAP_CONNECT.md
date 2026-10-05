# Design: `map connect`, the local companion

**Status:** proposal for review (ticket #89). The build is ticket #90.
**Spec:** 5j, 14.14. Product requirements are in the spec; this file is the technical design.

## What it does

`map connect` is a small local server that the developer starts in the repo. It lets the AppMap web page do three things that a web page cannot do alone:

1. **Hand to an agent.** A click puts a prompt (a ticket prompt, open questions, map edits, a tool to grant, an environment item to set up) into the developer's agent tool. The developer presses Enter to run it. The page then shows the result.
2. **Local checks** of the environment requirements (5e): present, missing or wrong version. Never a value.
3. **Usage events** (5f): the plugin's hooks send them through the companion when it runs.

Rules from the spec, kept as design constraints:

- Optional. Without it, the page uses the deep links and Copy prompt that it has today.
- One command starts it: `npx -y github:atralice/appmap connect` (D-7), in the repo.
- The web app still never writes to the repo. The local agent writes, under the developer's control and the control hook.
- A prompt goes in only when a person clicks, and runs only when the developer presses Enter. No triggers, no schedule, no queue: one pending hand-off at a time, and a new click replaces it.

## 1. Putting a prompt into each agent tool

Options that we looked at:

| Option | How | For | Against |
|---|---|---|---|
| **A. Deep link, run by the companion** | The companion opens `claude-cli://open?repo=…&q=…` (or the desktop link) on the machine. A long prompt goes into a file, and the link carries a short prompt that points to it. | Claude Code fills in the prompt and waits for Enter: that is the rule. It is what the page does today, so it already works. No length limit. | Claude Code and Claude desktop only. The page sees "opened", not the run itself. |
| **B. Launch in the companion's terminal** | The companion prints the prompt and waits for Enter in its own terminal, then starts the agent CLI there with the prompt (`claude`, `codex`, `cursor-agent`). | Any agent with a CLI. The companion owns the process, so it sees the exit. | It takes over the companion's terminal. The Enter is in the companion, not in the agent. |
| **C. MCP channel** | An MCP server that is in a running Claude Code session pushes the prompt into it. | No new window. | Research preview. The agent acts on a pushed message without an Enter from the developer, which breaks the rule. |
| **D. ACP (Agent Client Protocol)** | The companion is an ACP client that starts agents and sends them prompts. | One protocol for several agents, with a stream of the result. | A large client to build and keep up to date. The developer does not see the prompt in their own tool. |

**Recommendation: A for Claude Code and Claude desktop, B for other agent CLIs, behind one `handoff` adapter.** A keeps the developer in their own tool and keeps the Enter there. B is the fallback for tools with no deep link. C and D wait: C breaks the Enter rule today, and D is more than Phase 1b needs.

**Long prompts.** The companion writes the prompt to `.appmap/handoff/<id>.md` in the repo. `.appmap/` is added to `.git/info/exclude`, so it never reaches a commit. The deep link then says: "Read .appmap/handoff/<id>.md and follow it." The file stays until the next hand-off replaces it.

**The result on the page.** The page asks the companion for the status of the hand-off: `opened` (the link or the CLI started), then, for B, `exited` with the exit code. For both, the companion also reports the branch and the pull request that the run made, when it finds them: a new branch whose name has the ticket number, and `gh pr list --head <branch>`. IDs only: a branch name, a pull request number. The page shows "Opened in Claude Code", then "Pull request #123".

## 2. Pairing once, with terminal confirmation

1. `map connect` binds to `127.0.0.1` only, on port 47820 (or the next free one), and prints a six-digit code.
2. On the Control page, the developer selects **Connect this machine** and types the code.
3. The page sends `POST /pair { code }`. The companion checks the code (five tries, then a new code) and the `Origin` (see 4), then asks in the terminal: "Pair with AppMap at https://… in your browser? [y/N]".
4. On `y`, the companion makes a random 256-bit token. It keeps a hash of it in `~/.appmap/connect.json` (mode 600) and gives the token to the page once. The page keeps it in `localStorage` for that origin.
5. Every later request has `Authorization: Bearer <token>`. `map connect --forget` deletes the pairing.

The token is a local key between one browser and one machine. It is never sent to the AppMap server, and it gives access to nothing on GitHub.

## 3. The browser's private-network rules

A page on `https://` that calls `http://127.0.0.1` is allowed as mixed content, because browsers treat loopback as a secure context. Two rules still apply:

- **CORS with Private Network Access (Chrome).** The preflight has `Access-Control-Request-Private-Network: true`. The companion answers with `Access-Control-Allow-Private-Network: true`, `Access-Control-Allow-Origin: <the AppMap origin>` (never `*`), the methods and the `Authorization` header.
- **Local Network Access permission (newer Chrome).** The browser can ask the person to allow the page to reach the local network. The page explains this before the first call. A refusal leaves the page with deep links and Copy prompt.

Safari and Firefox allow loopback calls with normal CORS. The page tests the companion with `GET /hello` before it shows the companion buttons.

## 4. Accepting only AppMap

- Bind to `127.0.0.1`. Never to `0.0.0.0`.
- `Origin` must be the AppMap web app: `APPMAP_URL`, or `--origin <url>` (a pull request preview, or `http://localhost:3000` for local work). Any other origin gets 403 and no CORS headers.
- `Host` must be `127.0.0.1:<port>` or `localhost:<port>`. This stops DNS rebinding.
- Every call except `/hello` and `/pair` needs the pairing token.
- The companion never takes a command from the page. A hand-off carries prompt text only. The checks run the `check` commands of `.map/requirements.yaml` in the repo on disk, not commands that the page sends.

## 5. Usage events through the companion

`map usage` (the plugin's hook, #86) looks for `~/.appmap/connect.json`. When a companion runs for the repo, it posts the event to `POST /usage` on the companion. Else it sends to `APPMAP_URL` directly, as today. The companion:

- checks the event as the server does (kind, repo, session hash, counts, times) and drops anything else;
- sends it to `APPMAP_URL/api/usage` with `APPMAP_USAGE_TOKEN`, which only the companion then needs;
- keeps up to 1000 events in memory when AppMap is down, and sends them again later. It writes nothing to disk.

## 6. Local checks with no values

`POST /checks` runs every item of `.map/requirements.yaml`, one at a time, with a 10 s limit each:

| Kind | Check | Result |
|---|---|---|
| `cli` | The `check` command. With a `version`, the first version number in its output is compared with it (`22.x`, `>=2.40`). | `present`, `missing` (not found, or it failed), `wrong-version` |
| `env` | The name is in the environment of the companion, or is set in `.env`, `.env.local`, `web/.env.local`. The file reader keeps the part before `=` and drops the rest of each line at once. | `present`, `missing` |
| `database`, `service` | The `check` command when there is one. | `present`, `missing`, or `unknown` (no check) |

What leaves the machine: requirement id, result, the time, and a machine id (a hash of the host name, so the page can say "this Mac"). Never a value, never command output. The page shows the results on the Control page and sends them to the web app, which keeps the last result for each machine in the database (`local_checks`, reset by a rebuild: the companion runs them again).

## API

| Call | Token | What |
|---|---|---|
| `GET /hello` | no | `{ app: "appmap-connect", version, repo, paired }` |
| `POST /pair { code }` | no | The token, after the terminal confirmation |
| `POST /handoff { prompt, tool?, ticket? }` | yes | `{ id, status: "waiting" }`. Writes the file, opens the tool (A), or waits for Enter in the terminal (B) |
| `GET /handoff/<id>` | yes | `{ status: opened | exited | replaced, exitCode?, branch?, pr? }` |
| `POST /checks` | yes | `{ machine, at, results: [{ id, status }] }` |
| `POST /usage` | no token, loopback only | Used by `map usage` on the same machine; checked like the server |

## Open questions for Antonio

1. **Port.** A fixed port (47820) is easy to find from the page. Fine, or do you want the page to try a small range?
2. **Where the companion runs from.** `npx -y github:atralice/appmap connect` (D-7), or also as a plugin command in Claude Code?
3. **B for other agents** (Codex, Cursor) is in the design, but the spec says Codex and Cursor wait (5i). Build only A now?

These are not recorded as decisions: they are design questions for this review, not calls in a critical part.
