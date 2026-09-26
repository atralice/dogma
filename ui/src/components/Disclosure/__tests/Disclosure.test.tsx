import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Disclosure } from '../Disclosure.js';

describe('Disclosure', () => {
  it('opens and closes from its summary', async () => {
    const { container } = render(<Disclosure summary="Detailed steps">step 1</Disclosure>);
    const details = container.querySelector('details')!;
    expect(details.open).toBe(false);
    await userEvent.click(screen.getByText('Detailed steps'));
    expect(details.open).toBe(true);
    expect(details).toHaveAttribute('data-open', 'true');
    await userEvent.click(screen.getByText('Detailed steps'));
    expect(details.open).toBe(false);
  });
});
