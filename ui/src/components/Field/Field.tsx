import * as stylex from '@stylexjs/stylex';
import {
  useId,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { shared, text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';

const s = stylex.create({
  field: { display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, borderWidth: 0, padding: 0, margin: 0 },
  legend: { padding: 0, marginBottom: 6 },
  hint: { color: colors.inkMuted },
  error: { color: colors.crit },
  control: {
    boxSizing: 'border-box',
    width: '100%',
    minHeight: 32,
    paddingBlock: 6,
    paddingInline: space.s2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: { default: colors.controlBorder, ':focus-visible': colors.focusRing },
    backgroundColor: colors.raised,
    color: colors.ink,
    fontFamily: fonts.sans,
    fontSize: 13,
    lineHeight: '20px',
    opacity: { default: 1, ':disabled': 0.45 },
    '::placeholder': { color: colors.inkFaint },
  },
  invalid: { borderColor: colors.crit },
  area: { minHeight: 72, resize: 'vertical' },
  select: { cursor: 'pointer' },
  row: { display: 'flex', flexWrap: 'wrap', rowGap: 6, columnGap: 14 },
  check: { display: 'inline-flex', alignItems: 'center', gap: space.s2, cursor: 'pointer', color: colors.ink },
  box: { margin: 0, width: 14, height: 14, accentColor: colors.accent, cursor: 'pointer' },
  choices: { display: 'flex', flexDirection: 'column', gap: 6 },
  choice: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: space.s2,
    boxSizing: 'border-box',
    width: '100%',
    paddingBlock: space.s2,
    paddingInline: space.s3,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    backgroundColor: { default: 'transparent', ':hover:not(:disabled)': colors.raised },
    color: colors.ink,
    fontFamily: fonts.sans,
    fontSize: 13,
    lineHeight: '20px',
    textAlign: 'left',
    cursor: { default: 'pointer', ':disabled': 'default' },
    opacity: { default: 1, ':disabled': 0.5 },
  },
  choiceSelected: { borderColor: colors.accent, backgroundColor: colors.accentWash },
  // A filled dot when chosen, a hollow ring when not: the state reads without colour.
  dot: {
    flexShrink: 0,
    marginTop: 4,
    boxSizing: 'border-box',
    width: 12,
    height: 12,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderStyle: 'solid',
    borderColor: colors.controlBorder,
  },
  dotSelected: { borderColor: colors.accent, borderWidth: 4 },
  choiceText: { flex: 1, minWidth: 0 },
  choiceMeta: { color: colors.inkMuted },
});

export interface FieldProps extends Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'style' | 'children'>, StyleProps {
  label: ReactNode;
  /** Help under the control, in muted text. */
  hint?: ReactNode;
  /** Replaces the hint and marks the control invalid. */
  error?: ReactNode;
  /** Render-prop so the control gets the ids it needs: `{(p) => <TextInput {...p} />}`. */
  children: (control: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode;
}

/** A labelled form control with optional hint or error. Label above, never a placeholder in its place. */
export function Field({ label, hint, error, children, xstyle, className, style, ...rest }: FieldProps) {
  const id = useId();
  const noteId = hint || error ? `${id}-note` : undefined;
  return (
    <div {...rest} {...sx([s.field, xstyle], className, style)}>
      <label htmlFor={id} {...stylex.props(text.label)}>
        {label}
      </label>
      {children({ id, 'aria-describedby': noteId, 'aria-invalid': error ? true : undefined })}
      {noteId && (
        <span id={noteId} {...stylex.props(text.small, error ? s.error : s.hint)}>
          {error ?? hint}
        </span>
      )}
    </div>
  );
}

type ControlStyle = StyleProps & { invalid?: boolean };

export type TextInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'style'> & ControlStyle & { ref?: Ref<HTMLInputElement> };

export function TextInput({ invalid, xstyle, className, style, type = 'text', ...rest }: TextInputProps) {
  const bad = invalid || rest['aria-invalid'] === true;
  return <input type={type} {...rest} {...sx([s.control, bad && s.invalid, shared.focusRing, xstyle], className, style)} />;
}

export type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className' | 'style'> & ControlStyle & { ref?: Ref<HTMLTextAreaElement> };

export function TextArea({ invalid, xstyle, className, style, ...rest }: TextAreaProps) {
  const bad = invalid || rest['aria-invalid'] === true;
  return <textarea {...rest} {...sx([s.control, s.area, bad && s.invalid, shared.focusRing, xstyle], className, style)} />;
}

export interface SelectOption<T extends string = string> {
  value: T;
  label: ReactNode;
}

export type SelectProps<T extends string = string> = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className' | 'style' | 'children'> &
  ControlStyle & { options: readonly SelectOption<T>[]; ref?: Ref<HTMLSelectElement> };

/** Native select, styled as an input. */
export function Select<T extends string = string>({ options, invalid, xstyle, className, style, ...rest }: SelectProps<T>) {
  const bad = invalid || rest['aria-invalid'] === true;
  return (
    <select {...rest} {...sx([s.control, s.select, bad && s.invalid, shared.focusRing, xstyle], className, style)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'style' | 'type'> &
  StyleProps & { label?: ReactNode };

/** Native checkbox in the accent colour, with an optional label beside it. */
export function Checkbox({ label, xstyle, className, style, ...rest }: CheckboxProps) {
  const box = <input type="checkbox" {...rest} {...stylex.props(s.box, shared.focusRing)} />;
  if (!label) return <span {...sx([s.check, xstyle], className, style)}>{box}</span>;
  return (
    <label {...sx([s.check, text.small, xstyle], className, style)}>
      {box}
      {label}
    </label>
  );
}

export interface CheckboxGroupProps<T extends string = string> extends Omit<HTMLAttributes<HTMLFieldSetElement>, 'className' | 'style' | 'onChange'>, StyleProps {
  legend: ReactNode;
  options: readonly { value: T; label: ReactNode }[];
  value: readonly T[];
  onChange: (value: T[]) => void;
}

/** Several independent yes/no options under one legend, laid out in a wrapping row. */
export function CheckboxGroup<T extends string = string>({ legend, options, value, onChange, children, xstyle, className, style, ...rest }: CheckboxGroupProps<T>) {
  const toggle = (v: T) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <fieldset {...rest} {...sx([s.field, xstyle], className, style)}>
      <legend {...stylex.props(text.label, s.legend)}>{legend}</legend>
      <div {...stylex.props(s.row)}>
        {options.map((o) => (
          <Checkbox key={o.value} label={o.label} checked={value.includes(o.value)} onChange={() => toggle(o.value)} />
        ))}
      </div>
      {children}
    </fieldset>
  );
}

export interface ChoiceOption<T extends string | number = string> {
  value: T;
  label: ReactNode;
  /** Muted text after the label: "suggested by Claude", "current answer". */
  meta?: ReactNode;
  disabled?: boolean;
}

export interface ChoiceGroupProps<T extends string | number = string> extends Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'style' | 'onChange'>, StyleProps {
  options: readonly ChoiceOption<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  /** Accessible name of the group, e.g. "Answer D-6". */
  'aria-label': string;
}

/** One choice out of a few full-width options, e.g. the answers to a decision. Arrow keys move the choice. */
export function ChoiceGroup<T extends string | number = string>({ options, value, onChange, xstyle, className, style, ...rest }: ChoiceGroupProps<T>) {
  const enabled = options.filter((o) => !o.disabled);
  const move = (step: number) => {
    const i = enabled.findIndex((o) => o.value === value);
    const next = enabled[(i + step + enabled.length) % enabled.length];
    if (next) onChange(next.value);
  };
  return (
    <div
      role="radiogroup"
      {...rest}
      onKeyDown={(e) => {
        const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const group = e.currentTarget;
        move(step);
        requestAnimationFrame(() => group.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
      }}
      {...sx([s.choices, xstyle], className, style)}
    >
      {options.map((o) => {
        const selected = o.value === value;
        const tabbable = value === undefined ? o === enabled[0] : selected;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            data-selected={selected || undefined}
            disabled={o.disabled}
            tabIndex={tabbable ? 0 : -1}
            onClick={() => onChange(o.value)}
            {...stylex.props(s.choice, selected && s.choiceSelected, shared.focusRing)}
          >
            <span aria-hidden {...stylex.props(s.dot, selected && s.dotSelected)} />
            <span {...stylex.props(s.choiceText)}>
              {o.label}
              {o.meta && <span {...stylex.props(text.small, s.choiceMeta)}> · {o.meta}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
