import { Callout, CopyButton, InlineCode, Panel, PanelBody, PanelHeader, Text } from '@appmap/ui';

/** The prompt that drafts the app map of a repo that has a map but no nodes yet. The onboarding skill drafts them from the code. */
export const DRAFT_APP_MAP_PROMPT =
  'This repo has an AppMap in .map/ but no app map yet (.map/nodes/). Read the onboarding skill with `gh api repos/atralice/appmap/contents/skills/appmap-onboard/SKILL.md -H \'Accept: application/vnd.github.raw\'` and follow its app map step: draft the nodes and the sources from the code, rewrite the flows with nodes, run `map validate`, and report what you checked and what you guessed. Do not commit.';

/** The Map tab of a repo with no app map: how to draft one. */
export function NoAppMap({ owner, repo }: { owner: string; repo: string }) {
  return (
    <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
      <Panel>
        <PanelHeader title="No app map yet" />
        <PanelBody>
          <Text as="p" style={{ marginBottom: '16px' }}>
            <Text as="strong">{owner}/{repo}</Text> has a map, but no <InlineCode>.map/nodes/</InlineCode> yet. The app map shows what the app is: its places, and the ways between them. An agent drafts it from the code.
          </Text>
          <Callout tone="accent" title="Paste this into your agent, in the repo" style={{ marginBottom: '12px' }}>
            <Text as="p" variant="small" style={{ whiteSpace: 'pre-wrap' }}>{DRAFT_APP_MAP_PROMPT}</Text>
          </Callout>
          <CopyButton text={DRAFT_APP_MAP_PROMPT} label="Copy prompt" size="sm" />
        </PanelBody>
      </Panel>
    </main>
  );
}
