import { Owner } from '@appmap/ui';

/** Owner names, or "no owner yet": a missing owner is a normal state, not a gap to flag. */
export function Owners({ names }: { names: string[] }) {
  if (names.length === 0) return <Owner />;
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '8px' }}>
      {names.map((name) => <Owner key={name} name={name} />)}
    </span>
  );
}
