import { Person, Text } from '@appmap/ui';

/** Owner names, or "No owner yet": a missing owner is a normal state, not a gap to flag. */
export function Owners({ names }: { names: string[] }) {
  if (names.length === 0) return <Text variant="small" tone="muted">No owner yet</Text>;
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '8px' }}>
      {names.map((name) => <Person key={name} person={{ name }} />)}
    </span>
  );
}
