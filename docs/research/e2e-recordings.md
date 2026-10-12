# #49: watch e2e runs (recordings) for each feature

Checked on 2026-10-12, in this repo and in the official docs. Today this repo's e2e tests take step screenshots on the developer's machine only. They use the Playwright library under `node:test`, and the files go to `web/.e2e`, which git ignores. No CI workflow runs the e2e tests or uploads artifacts. The repo has 0 Actions artifacts (GitHub API). Recordings can therefore come from two places today, and both exist already: GitHub Actions artifacts and the screenshots in the PR proof bundle. A run points back to features through the test file path. Each feature's `tests` field already lists its e2e files, and one file can cover several features. The GitHub API lets the AppMap GitHub App list and download a run's artifacts with read access to "Actions". Artifacts are zip files, are kept for 90 days by default, and their links need a GitHub login. The spec says stakeholders never need GitHub, so the web app would have to fetch the files and show them.

## What this repo produces today (checked here)

- There are 7 test files in `web/e2e/`, run with `npm run test:e2e --workspace=@appmap/web`. They use `chromium.launch()` from the `playwright` library (^1.63.0), not the `@playwright/test` runner. There is no `playwright.config`.
- Screenshots go to `E2E_OUTPUT` or `web/.e2e/` (git ignores it) as `<file-prefix>-<n>-<step>.png`, for example `app-map-1-lantern.png`. Counts: app-map 12, map-and-control 9, flows-and-roles 5, feature-actions 4. `overseer` takes one full-page shot. decision-cards and setup-requirements take none.
- There is no video and no trace. The library records them only when the code asks for them: `browser.newContext({ recordVideo: { dir } })` for video, and `context.tracing.start({ screenshots: true, snapshots: true })` with `tracing.stop({ path: 'trace.zip' })` for a trace (https://playwright.dev/docs/videos, https://playwright.dev/docs/trace-viewer).
- The CI workflows are `ui.yml`, `validate-schema.yml` and `open-proposals.yml`. None runs `test:e2e` and none uses `actions/upload-artifact`. `GET /repos/atralice/appmap/actions/artifacts` returns `total_count: 0`. The repo is private.
- There is also a granted tool, `web-screenshots` (`.map/tools.yaml`). It saves page screenshots to `docs/screenshots` for proof. These are pictures of pages, not test runs.
- The proof bundle (`packages/core/src/proof.ts`) has a "Screenshots" line. Agents attach the images with `gh pr create --attach` or `gh pr comment --attach` (docs/SCHEMA.md).

## Open question 1: where do recordings come from?

| Source | What it gives | Access | Fit |
|---|---|---|---|
| **PR proof bundle** (the screenshots that agents attach) | The step screenshots of the change, in the PR description or a comment | Image links that GitHub hosts. For a private repo the viewer probably needs a GitHub login (**unknown**, not checked) | It exists now and needs no CI. It covers one PR only and does not show the latest run of a feature |
| **GitHub Actions artifacts** (the team's own CI uploads `web/.e2e`, videos or `trace.zip`) | The files of each run, for every push or PR | REST API. The App needs "Actions: read" (see below) | The issue's own constraint. It needs an e2e job in the team's CI. That job belongs to the team, not to AppMap |
| **Playwright HTML report or trace viewer** | Step-by-step replay | trace.playwright.dev opens `?trace=<url>` in the browser, without sending the data anywhere. But the server of the trace file must allow CORS (https://playwright.dev/docs/trace-viewer) | Artifact download links are 1-minute redirects that need auth. It is **unknown** if the viewer can open them directly. AppMap would probably have to serve the zip itself |

Recommendation: use both, in this order. First the proof bundle, because it exists now. Then Actions artifacts, read-only, when a team's CI uploads them. AppMap reads what the CI made. It never starts runs.

## Open question 2: how does a run point back to a feature?

- Use the test file path. `tests` already holds the e2e file paths (for example `map-browser: [web/e2e/feature-actions.test.ts, web/e2e/map-and-control.test.ts, web/e2e/flows-and-roles.test.ts]`), and the E2E dashboard (#29) already uses them. The mapping is many-to-many: `flows-and-roles.test.ts` covers `map-browser`, `role-page` and `flow-page`.
- To go from a recording to a file, put each test file's output in its own folder named after the file, for example `.e2e/flows-and-roles/…png`. This is a naming convention, not a new field. Today all screenshots go into one flat folder, and only the file-name prefix (for example `app-map-`) tells which test made them.
- Tags or test titles would allow a finer link (one test, not one file). No `.map/` field holds them, and adding one is a schema change. Not needed first.

## What the GitHub API allows (docs)

- To list artifacts, use `GET /repos/{o}/{r}/actions/artifacts` (the whole repo) or `GET /repos/{o}/{r}/actions/runs/{run_id}/artifacts` (one run). To get one artifact, use `GET …/artifacts/{id}`. To download, use `GET …/artifacts/{id}/zip`: this returns a 302 to a URL that expires after 1 minute, and the format is always zip (https://docs.github.com/en/rest/actions/artifacts).
- A GitHub App needs the repository permission "Actions: read" to list, get and download (https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps). A classic token needs the `repo` scope for a private repo. **Unknown:** does the AppMap App have "Actions: read" today? It reads Actions secret and variable *names* (`web/src/lib/db/github-reader.ts`), but that is a different permission.
- `actions/upload-artifact` keeps files for 90 days by default (1 to 90, or up to the repo or org limit). With `archive: false` it uploads one file without a zip. Its `artifact-url` output needs a GitHub login (https://github.com/actions/upload-artifact). So old recordings expire, and a stakeholder cannot open the link without GitHub.
- Spec rules that apply: "stakeholders never need GitHub", and "Client-derived data stored with us" is a non-goal (section 12). Screenshots of a client's app are client-derived. So the web app should fetch them from GitHub when someone asks (with the App token) and send them on to the viewer. It should not copy them into AppMap's database or storage.

## Non-goal check ("AppMap does not build run infrastructure")

These steps stay inside the rule: reading artifacts that the team's CI already made, linking them to features through `tests`, and showing them. Each of these steps breaks the rule: running the tests, hosting a test runner, storing recordings, adding a live view, or AppMap starting CI runs. An e2e job in a client's CI is the client's own CI. For this repo (dogfood), adding such a job to `.github/workflows` is a normal change in the repo. Antonio decides it, and it is not part of the AppMap product.

## Recommended next step

The smallest step needs no API work and no CI:
1. In `map proof`, when a changed part has `tests`, ask for the e2e step screenshots of those test files under "Screenshots". Agents already make the screenshots in `web/.e2e` and already attach images with `gh --attach`. A human can then see what the agent tested, linked to the feature, in the PR.
2. Change the e2e files so that each test file writes to its own subfolder (`.e2e/<test-file>/`). Then any later reader can map files to features with no new field.

After that, and only when a team's CI uploads its e2e output as an artifact: add a read-only "Latest run" link on a feature's E2E tab. The web app fetches the artifact with the App's "Actions: read" permission and shows the images. Before you build this, check that the App has that permission. A person must decide if the App asks for it.

## Status (2026-10-12)

The smallest step is done. `map proof` adds an "E2E steps" line when a changed part has e2e tests: it names the test files, and asks for their step screenshots. Each e2e file in `web/e2e/` writes to its own folder, `.e2e/<test file>/`, so a screenshot links to the features of its file. Still open: reading CI artifacts for a "Latest run" view. That needs the App's "Actions: read" permission, and a person decides it.
