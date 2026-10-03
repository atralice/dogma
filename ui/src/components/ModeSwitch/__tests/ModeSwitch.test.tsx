import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModeSwitch } from '../ModeSwitch.js';

describe('ModeSwitch', () => {
  it('renders the three modes in order and reports changes', async () => {
    const onChange = vi.fn();
    render(<ModeSwitch value="eng" onChange={onChange} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['eng', 'product', 'dashboard']);
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(buttons[2]);
    expect(onChange).toHaveBeenCalledWith('dashboard');
  });

  it('keeps the dot out of the accessible name', () => {
    render(<ModeSwitch value="product" onChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'product' })).toHaveAttribute('aria-pressed', 'true');
  });
});
