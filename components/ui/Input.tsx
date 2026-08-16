import type { InputHTMLAttributes } from "react";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  helperText?: string;
  error?: string;
};

export function Input({
  id,
  label,
  helperText,
  error,
  className = "",
  ...props
}: InputProps) {
  const descriptionId = helperText || error ? `${id}-description` : undefined;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={descriptionId}
        aria-invalid={Boolean(error)}
        className={`min-h-10 w-full rounded-md border bg-surface px-3 py-2 text-sm outline-none transition-colors placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-background disabled:text-muted ${
          error ? "border-danger" : "border-border"
        } ${className}`}
        {...props}
      />
      {(error || helperText) && (
        <p
          id={descriptionId}
          className={`mt-1.5 text-xs ${error ? "text-danger" : "text-muted"}`}
        >
          {error ?? helperText}
        </p>
      )}
    </div>
  );
}
