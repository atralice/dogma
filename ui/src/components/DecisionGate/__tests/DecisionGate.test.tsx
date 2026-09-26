import { render, screen } from '@testing-library/react';
import { DecisionGate, DecisionList } from '../DecisionGate.js';

describe('DecisionGate', () => {
  it('maps schema status to the gate state', () => {
    const { rerender } = render(<DecisionGate title="Use tokens" status="inferred" />);
    expect(screen.getByText('awaiting owner')).toBeInTheDocument();
    rerender(<DecisionGate title="Use tokens" status="inferred" blocking />);
    expect(screen.getByText('blocking merge')).toBeInTheDocument();
    rerender(<DecisionGate title="Use tokens" status="confirmed" rejected="story points" />);
    expect(screen.getByText('confirmed')).toBeInTheDocument();
    expect(screen.getByText('story points').tagName).toBe('S');
  });
});

describe('DecisionList', () => {
  it('divides every decision from the one before it, not the first', () => {
    render(
      <DecisionList>
        <DecisionGate title="A" status="confirmed" />
        <DecisionGate title="B" status="inferred" />
        <DecisionGate title="C" status="superseded" />
      </DecisionList>,
    );
    const gates = screen.getAllByRole('article');
    expect(gates.map((g) => g.hasAttribute('data-divided'))).toEqual([false, true, true]);
  });
});
