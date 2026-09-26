import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Modal } from '../Modal.js';

// jsdom has no showModal(); the component falls back to the `open` attribute, so we query hidden
// dialogs explicitly and drive Escape through the `cancel` event the browser would fire.
const dialog = () => screen.getByRole('dialog', { hidden: true });

describe('Modal', () => {
  it('renders nothing inside until open, then names itself from the title', () => {
    const { rerender } = render(<Modal open={false} onClose={() => {}} title="Confirm decision" description="Recorded in .map/decisions/." />);
    expect(dialog()).not.toHaveAttribute('open');
    expect(screen.queryByText('Confirm decision')).toBeNull();

    rerender(<Modal open onClose={() => {}} title="Confirm decision" description="Recorded in .map/decisions/." />);
    expect(dialog()).toHaveAttribute('open');
    expect(dialog()).toHaveAccessibleName('Confirm decision');
    expect(dialog()).toHaveAccessibleDescription('Recorded in .map/decisions/.');
  });

  it('asks the parent to close on Escape instead of closing itself', () => {
    const onClose = vi.fn();
    render(<Modal open onClose={onClose} title="T" />);
    const cancel = new Event('cancel', { cancelable: true });
    fireEvent(dialog(), cancel);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(cancel.defaultPrevented).toBe(true);
  });

  it('closes from the close button and the backdrop, but not from clicks inside', async () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="T" footer={<button>Confirm</button>}>
        <p>Body</p>
      </Modal>,
    );
    await userEvent.click(screen.getByText('Body'));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm', hidden: true }));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Close', hidden: true }));
    fireEvent.click(dialog());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('can keep the backdrop from closing', () => {
    const onClose = vi.fn();
    render(<Modal open onClose={onClose} title="T" closeOnBackdrop={false} />);
    fireEvent.click(dialog());
    expect(onClose).not.toHaveBeenCalled();
  });

  it('renders children without chrome when bare', () => {
    render(
      <Modal open onClose={() => {}} bare aria-label="Command palette">
        <input aria-label="query" />
      </Modal>,
    );
    expect(dialog()).toHaveAccessibleName('Command palette');
    expect(screen.queryByRole('button', { name: 'Close', hidden: true })).toBeNull();
  });
});
