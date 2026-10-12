import { Callout, CopyButton, InlineCode, Panel, PanelBody, PanelHeader, Text } from '@appmap/ui';

/** The prompt that drafts the app map of a repo that has a map but no nodes yet, from core's onboarding prompt. */
export const draftAppMapPrompt = (onboard: string) =>
  `This repo has an AppMap in .map/ but no app map yet (.map/nodes/). ${onboard} The rest of the map is already there: do only the part "The app map" in Step 1 of the skill. Draft the nodes and the sources from the code, rewrite the flows with nodes, run \`map validate\`, and report what you checked and what you guessed. Do not commit.`;

/**
 * The Map tab of a repo with no app map: how to draft one. `onboardPrompt` is core's `ONBOARD_PROMPT`, passed from the
 * server page so core stays out of the client bundle.
 */
export function NoAppMap({ owner, repo, onboardPrompt }: { owner: string; repo: string; onboardPrompt: string }) {
  const prompt = draftAppMapPrompt(onboardPrompt);
  return (
    <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
      <Panel>
        <PanelHeader title="No app map yet" />
        <PanelBody>
          <Text as="p" style={{ marginBottom: '16px' }}>
            <Text as="strong">{owner}/{repo}</Text> has a map, but no <InlineCode>.map/nodes/</InlineCode> yet. The app map shows what the app is: its places, and the ways between them. An agent drafts it from the code.
          </Text>
          <Callout tone="accent" title="Paste this into your agent, in the repo" style={{ marginBottom: '12px' }}>
            <Text as="p" variant="small" style={{ whiteSpace: 'pre-wrap' }}>{prompt}</Text>
          </Callout>
          <CopyButton text={prompt} label="Copy prompt" size="sm" />
        </PanelBody>
      </Panel>
    </main>
  );
}
