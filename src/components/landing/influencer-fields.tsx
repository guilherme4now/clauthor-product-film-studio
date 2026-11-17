
import { useId, type ReactNode } from 'react';

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  optional?: boolean;
  type?: 'text' | 'url' | 'number';
  maxLength?: number;
  hint?: ReactNode;
}

export function TextField({ label, value, onChange, placeholder, optional, type = 'text', maxLength = 200, hint }: TextFieldProps) {
  const id = useId();
  return (
    <label className="time-exec-label" htmlFor={id}>
      <span>{label} {optional && <em>opcional</em>}</span>
      <input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <small className="infl-hint">{hint}</small>}
    </label>
  );
}

interface TextAreaFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  optional?: boolean;
  maxLength?: number;
  rows?: number;
}

export function TextAreaField({ label, value, onChange, placeholder, optional, maxLength = 600, rows = 3 }: TextAreaFieldProps) {
  const id = useId();
  return (
    <label className="time-exec-label" htmlFor={id}>
      <span>{label} {optional && <em>opcional</em>}</span>
      <textarea
        id={id}
        className="time-exec-textarea"
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        rows={rows}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
