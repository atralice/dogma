import { parseSubject } from '../schema.js';

describe('parseSubject', () => {
  it('splits on the first colon only', () => {
    expect(parseSubject('feature:map-pack')).toEqual({ kind: 'feature', id: 'map-pack' });
    expect(parseSubject('decision:a:b')).toEqual({ kind: 'decision', id: 'a:b' });
    expect(parseSubject('workspace')).toEqual({ kind: null, id: 'workspace' });
  });
});
