import { InlineCode, Text } from '@appmap/ui';
import type { E2EView } from '@/lib/glance';

/** The e2e tests the map points to for a part or zone. A critical one with none reads as a gap. */
export function E2ETests({ e2e }: { e2e: E2EView }) {
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
      <Text tone={e2e.gap ? 'crit' : e2e.covered ? undefined : 'muted'}>{e2e.gap ? `${e2e.line}. Critical, with no e2e tests.` : e2e.line}</Text>
      {e2e.tests.map((t) => (
        <InlineCode key={t}>{t}</InlineCode>
      ))}
    </span>
  );
}
