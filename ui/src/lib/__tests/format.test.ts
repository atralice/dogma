import { formatCompact, formatInt } from '../format.js';

describe('format', () => {
  it('formats integers and compact readouts', () => {
    expect(formatInt(2110)).toBe('2,110');
    expect(formatCompact(950)).toBe('950');
    expect(formatCompact(2110)).toBe('2.1k');
    expect(formatCompact(2000)).toBe('2k');
    expect(formatCompact(38_400)).toBe('38k');
    expect(formatCompact(1_250_000)).toBe('1.3M');
  });
});
