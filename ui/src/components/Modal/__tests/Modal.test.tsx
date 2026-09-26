import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BareModal, Modal, ModalBody, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '../Modal.js';

// jsdom has no showModal(); the component falls back to the `open` attribute, so we query hidden
// dialogs explicitly and drive Escape through the `cancel` event the browser would fire.
const dialog = () => screen.getByRole('dialog', { hidden: true });

function Confirm({ open = true, onClose = () => {}, closeOnBackdrop }: { open?: boolean; onClose?: () => void; closeOnBackdrop?: boolean }) {
  return (
    <Modal open={open} onClose={onClose} closeOnBackdrop={closeOnBackdrop}>
      <ModalHeader>
        <ModalTitle>Confirm decision</ModalTitle>
        <ModalDescription>Recorded in .map/decisions/.</ModalDescription>
      </ModalHeader>
      <ModalBody>
        <p>Body</p>
      </ModalBody>
      <ModalFooter>
        <button>Confirm</button>
      </ModalFooter>
    </Modal>
  );
}

describe('Modal', () => {
  it('renders nothing inside until open, then names itself from its title and description parts', () => {
    const { rerender } = render(<Confirm open={false} />);
    expect(dialog()).not.toHaveAttribute('open');
    expect(screen.queryByText('Confirm decision')).toBeNull();

    rerender(<Confirm open />);
    expect(dialog()).toHaveAttribute('open');
    expect(dialog()).toHaveAccessibleName('Confirm decision');
    expect(dialog()).toHaveAccessibleDescription('Recorded in .map/decisions/.');
  });

  it('asks the parent to close on Escape instead of closing itself', () => {
    const onClose = vi.fn();
    render(<Confirm onClose={onClose} />);
    const cancel = new Event('cancel', { cancelable: true });
    fireEvent(dialog(), cancel);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(cancel.defaultPrevented).toBe(true);
  });

  it('closes from the header close button and the backdrop, but not from clicks inside', async () => {
    const onClose = vi.fn();
    render(<Confirm onClose={onClose} />);
    await userEvent.click(screen.getByText('Body'));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm', hidden: true }));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Close', hidden: true }));
    fireEvent.click(dialog());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('can keep the backdrop from closing', () => {
    const onClose = vi.fn();
    render(<Confirm onClose={onClose} closeOnBackdrop={false} />);
    fireEvent.click(dialog());
    expect(onClose).not.toHaveBeenCalled();
  });

  it('has no close button or name reference without a header', () => {
    render(
      <Modal open onClose={() => {}} aria-label="Settings">
        <ModalBody>Body</ModalBody>
      </Modal>,
    );
    expect(dialog()).toHaveAccessibleName('Settings');
    expect(dialog()).not.toHaveAttribute('aria-labelledby');
    expect(screen.queryByRole('button', { name: 'Close', hidden: true })).toBeNull();
  });

  it('BareModal renders its children with no chrome', () => {
    render(
      <BareModal open onClose={() => {}} aria-label="Command palette">
        <input aria-label="query" />
      </BareModal>,
    );
    expect(dialog()).toHaveAccessibleName('Command palette');
    expect(screen.queryByRole('button', { name: 'Close', hidden: true })).toBeNull();
  });

  it('fails loudly when a part is used outside a modal', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<ModalTitle>T</ModalTitle>)).toThrow('<ModalTitle> must be inside <Modal>');
  });
});
