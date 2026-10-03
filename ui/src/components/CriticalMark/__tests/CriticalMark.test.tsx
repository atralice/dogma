import { render, screen } from '@testing-library/react';
import { CriticalMark } from '../CriticalMark.js';

describe('CriticalMark', () => {
  it('shows the word next to the glyph', () => {
    render(<CriticalMark />);
    const root = screen.getByText('critical');
    expect(root).toHaveAttribute('data-critical');
  });
  it('keeps the word readable when the label is hidden', () => {
    render(<CriticalMark hideLabel />);
    const root = screen.getByTitle('critical');
    expect(root).toHaveAttribute('data-critical');
    expect(root).toHaveTextContent('critical');
  });
});
