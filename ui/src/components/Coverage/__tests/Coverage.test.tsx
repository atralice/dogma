import { render, screen } from '@testing-library/react';
import { Coverage } from '../Coverage.js';

describe('Coverage', () => {
  it('prints the fraction and clamps bar widths', () => {
    const { container } = render(<Coverage explained={2} touched={9} total={5} />);
    expect(screen.getByText('2/5')).toBeInTheDocument();
    // StyleX passes dynamic widths as an inline custom property.
    expect(container.querySelector('[data-part="touched"]')!.getAttribute('style')).toContain('100%');
    expect(container.querySelector('[data-part="explained"]')!.getAttribute('style')).toContain('40%');
  });
  it('shows a dash when not applicable', () => {
    render(<Coverage explained={0} touched={0} total={0} />);
    expect(screen.getByRole('img', { name: 'Not applicable' })).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
