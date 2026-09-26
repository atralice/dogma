import { render, screen } from '@testing-library/react';
import { Callout } from '../Callout.js';

describe('Callout', () => {
  it('shows its title in words, not only colour', () => {
    render(<Callout tone="crit" title="Configuration error" role="alert">GITHUB_APP_ID is missing</Callout>);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('data-tone', 'crit');
    expect(alert).toHaveTextContent('Configuration error');
    expect(alert).toHaveTextContent('GITHUB_APP_ID is missing');
  });
});
