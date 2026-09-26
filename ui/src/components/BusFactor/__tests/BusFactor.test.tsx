import { render, screen } from '@testing-library/react';
import { BusFactor } from '../BusFactor.js';

describe('BusFactor', () => {
  it('fills one pip per person and caps the label', () => {
    const { container, rerender } = render(<BusFactor count={1} risk />);
    expect(container.querySelectorAll('[data-filled]')).toHaveLength(1);
    expect(screen.getByRole('img', { name: 'Bus factor 1' })).toHaveAttribute('data-risk', 'true');
    rerender(<BusFactor count={5} />);
    expect(screen.getByRole('img', { name: 'Bus factor 3+' })).toBeInTheDocument();
  });
});
