import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { vi } from 'vitest';
import { List, ListItem } from '../List.js';

describe('List', () => {
  it('divides every item after the first', () => {
    render(
      <List>
        <ListItem title="a" />
        <ListItem title="b" />
        <ListItem title="c" />
      </List>,
    );
    const items = screen.getAllByRole('listitem');
    expect(items.map((li) => li.getAttribute('class') === items[0].getAttribute('class'))).toEqual([true, false, false]);
  });

  it('renders a link for href, a button for onClick and plain content otherwise', async () => {
    const onClick = vi.fn();
    render(
      <List>
        <ListItem title="atralice/appmap" href="/r/atralice/appmap" />
        <ListItem title="CLI" sub="surface:cli" onClick={onClick} selected />
        <ListItem title="static" />
      </List>,
    );
    expect(screen.getByRole('link', { name: 'atralice/appmap' })).toHaveAttribute('href', '/r/atralice/appmap');
    const button = screen.getByRole('button', { name: /CLI/ });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getAllByRole('listitem')[1]).toHaveAttribute('data-selected', 'true');
    expect(screen.getAllByRole('listitem')[2].querySelector('a, button')).toBeNull();
  });
});

describe('ListItem linkAs', () => {
  it('renders the link with the given component', () => {
    const RouterLink = ({ href, ...props }: { href: string }) => <a data-router href={href} {...props} />;
    render(
      <List>
        <ListItem title="appmap" href="/r/atralice/appmap" linkAs={RouterLink} />
      </List>,
    );
    expect(screen.getByRole('link', { name: 'appmap' })).toHaveAttribute('data-router');
  });
});

describe('ListItem ref', () => {
  it('points at the interactive element, not the <li>', () => {
    const ref = createRef<HTMLAnchorElement & HTMLButtonElement>();
    render(
      <List>
        <ListItem ref={ref} title="CLI" onClick={() => {}} />
      </List>,
    );
    expect(ref.current).toBe(screen.getByRole('button', { name: 'CLI' }));
  });
});
