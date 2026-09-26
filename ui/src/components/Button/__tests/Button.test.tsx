import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { Button, LinkButton } from '../Button.js';

describe('Button', () => {
  it('takes ref as a plain prop', () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Button ref={ref}>Copy pack</Button>);
    expect(ref.current).toBe(screen.getByRole('button', { name: 'Copy pack' }));
  });
});

describe('LinkButton', () => {
  it('is a single link, not a button inside a link', () => {
    const ref = createRef<HTMLAnchorElement>();
    render(<LinkButton ref={ref} href="/api/auth/signout" size="sm">Sign out</LinkButton>);
    expect(screen.getByRole('link', { name: 'Sign out' })).toHaveAttribute('href', '/api/auth/signout');
    expect(ref.current).toBe(screen.getByRole('link'));
    expect(screen.queryByRole('button')).toBeNull();
  });
});
