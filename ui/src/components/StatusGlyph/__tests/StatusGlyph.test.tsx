import { render, screen } from '@testing-library/react';
import { StatusGlyph } from '../StatusGlyph.js';

describe('StatusGlyph', () => {
  it('keeps the status readable when the label is hidden', () => {
    render(<StatusGlyph status="building" hideLabel />);
    const root = screen.getByTitle('building');
    expect(root).toHaveAttribute('data-status', 'building');
    expect(root).toHaveTextContent('building');
  });
});
