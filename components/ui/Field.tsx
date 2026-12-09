"use client";

import { useId } from "react";

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: "text" | "email" | "tel" | "date" | "time" | "number" | "password";
  min?: string;
  required?: boolean;
  autoComplete?: string;
  error?: string;
}

export function Field({ label, value, onChange, placeholder, type = "text", min, required, autoComplete, error }: FieldProps) {
  const errorId = useId();
  return (
    <label className="flex flex-col gap-1.5 text-[13.5px] text-black/55">
      <span id={`${errorId}-label`}>{label}{required && <span aria-hidden> *</span>}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        min={min}
        required={required}
        autoComplete={autoComplete}
        aria-labelledby={`${errorId}-label`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="min-h-[44px] min-w-0 rounded-xl border border-black/10 bg-cream px-3 text-[15px] text-ink outline-none focus:border-blue aria-[invalid=true]:border-danger"
      />
      {error && <span id={errorId} className="text-sm text-danger">{error}</span>}
    </label>
  );
}

interface TextareaProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
}

export function TextareaField({ label, value, onChange, placeholder, rows = 3 }: TextareaProps) {
  return (
    <label className="flex flex-col gap-1.5 text-[13.5px] text-black/55">
      {label}
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        className="rounded-xl border border-black/10 bg-cream px-3 py-2.5 text-[15px] text-ink outline-none focus:border-blue"
      />
    </label>
  );
}

interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: SelectProps<T>) {
  return (
    <label className="flex flex-col gap-1.5 text-[13.5px] text-black/55">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="min-h-[44px] rounded-xl border border-black/10 bg-cream px-3 text-[15px] text-ink outline-none focus:border-blue"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
