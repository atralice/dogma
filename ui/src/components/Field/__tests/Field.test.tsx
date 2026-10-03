import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { CheckboxGroup, ChoiceGroup, Field, TextInput } from '../Field.js';

describe('Field', () => {
  it('labels the control and links the hint', () => {
    render(<Field label="Title" hint="Short, in your words">{(p) => <TextInput {...p} />}</Field>);
    const input = screen.getByLabelText('Title');
    expect(input).toHaveAccessibleDescription('Short, in your words');
  });
  it('marks the control invalid on error', () => {
    render(<Field label="Title" error="Required">{(p) => <TextInput {...p} />}</Field>);
    expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('CheckboxGroup', () => {
  it('toggles values', () => {
    const onChange = vi.fn();
    render(<CheckboxGroup legend="Seen by" options={[{ value: 'dev', label: 'Developer' }, { value: 'agent', label: 'Agent' }]} value={['dev']} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Agent'));
    expect(onChange).toHaveBeenCalledWith(['dev', 'agent']);
    fireEvent.click(screen.getByLabelText('Developer'));
    expect(onChange).toHaveBeenCalledWith([]);
  });
});

function Choices() {
  const [value, setValue] = useState<string | undefined>();
  return (
    <ChoiceGroup
      aria-label="Answer D-6"
      value={value}
      onChange={setValue}
      options={[{ value: 'a', label: 'Branch' }, { value: 'b', label: 'Attach', meta: 'suggested' }, { value: 'c', label: 'Wiki', disabled: true }]}
    />
  );
}

describe('ChoiceGroup', () => {
  it('selects by click and skips disabled options with arrows', () => {
    render(<Choices />);
    const [a, b] = screen.getAllByRole('radio');
    fireEvent.click(b);
    expect(b).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(b, { key: 'ArrowDown' });
    expect(a).toHaveAttribute('aria-checked', 'true');
  });
});
