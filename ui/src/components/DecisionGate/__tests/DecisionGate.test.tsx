import { render, screen } from '@testing-library/react';
import { DecisionGate, DecisionList } from '../DecisionGate.js';

describe('DecisionGate', () => {
  it('maps the decision state to the gate state', () => {
    const { rerender } = render(<DecisionGate title="Use tokens" status="open" />);
    expect(screen.getByText('awaiting answer')).toBeInTheDocument();
    rerender(<DecisionGate title="Use tokens" status="proposed" />);
    expect(screen.getByText('proposed')).toBeInTheDocument();
    rerender(<DecisionGate title="Use tokens" status="proposed" blocking />);
    expect(screen.getByText('blocking merge')).toBeInTheDocument();
    rerender(<DecisionGate title="Use tokens" status="answered" rejected="story points" />);
    expect(screen.getByText('answered')).toBeInTheDocument();
    expect(screen.getByText('story points').tagName).toBe('S');
  });
});

describe('DecisionList', () => {
  it('divides every decision from the one before it, not the first', () => {
    render(
      <DecisionList>
        <DecisionGate title="A" status="answered" />
        <DecisionGate title="B" status="open" />
        <DecisionGate title="C" status="superseded" />
      </DecisionList>,
    );
    const gates = screen.getAllByRole('article');
    expect(gates.map((g) => g.hasAttribute('data-divided'))).toEqual([false, true, true]);
  });
});
