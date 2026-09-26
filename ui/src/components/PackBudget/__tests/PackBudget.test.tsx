import { render, screen } from '@testing-library/react';
import { PackBudget } from '../PackBudget.js';

describe('PackBudget', () => {
  const segments = [
    { label: 'feature+surface', tokens: 620 },
    { label: 'decisions', tokens: 1490 },
  ];
  it('totals segments against the budget', () => {
    render(<PackBudget budget={8000} segments={segments} command="map pack feature:map-pack" />);
    expect(screen.getByText('2,110 / 8,000 tok')).toBeInTheDocument();
    expect(screen.getByText('26% of budget')).toBeInTheDocument();
    expect(screen.getByText('map pack feature:map-pack')).toBeInTheDocument();
  });
  it('flags an over-budget pack', () => {
    const { container } = render(<PackBudget budget={2000} segments={segments} />);
    expect(screen.getByText('110 over budget')).toBeInTheDocument();
    expect(container.firstChild).toHaveAttribute('data-over', 'true');
  });
});
