import { render, screen } from '@testing-library/react';
import { SubjectId } from '../SubjectId.js';

describe('SubjectId', () => {
  it('splits kind and id, and handles bare subjects', () => {
    render(
      <>
        <SubjectId subject="feature:map-pack" />
        <SubjectId subject="workspace" href="/w" />
      </>,
    );
    expect(screen.getByText('feature:').parentElement).toHaveTextContent('feature:map-pack');
    expect(screen.getByRole('link')).toHaveTextContent(/^workspace$/);
  });
});
