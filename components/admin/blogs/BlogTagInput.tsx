"use client";

import { useState, type KeyboardEvent } from "react";

type BlogTagInputProps = {
  id: string;
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
  helperText?: string;
  disabled?: boolean;
};

export function BlogTagInput({
  id,
  label,
  value,
  onChange,
  helperText,
  disabled = false,
}: BlogTagInputProps) {
  const [draft, setDraft] = useState("");

  function addDraft() {
    const additions = draft
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    if (!additions.length) return;
    const known = new Set(value.map((item) => item.toLocaleLowerCase()));
    const next = [...value];
    additions.forEach((item) => {
      const normalized = item.toLocaleLowerCase();
      if (!known.has(normalized)) {
        known.add(normalized);
        next.push(item);
      }
    });
    onChange(next);
    setDraft("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addDraft();
    } else if (event.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <div className="flex min-h-10 flex-wrap items-center gap-2 rounded-md border border-border bg-surface px-2 py-1.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
        {value.map((item) => (
          <span
            key={item.toLocaleLowerCase()}
            className="inline-flex items-center gap-1 rounded-full bg-background px-2.5 py-1 text-xs font-medium"
          >
            {item}
            <button
              type="button"
              aria-label={`Remove ${item}`}
              disabled={disabled}
              className="text-muted hover:text-danger disabled:opacity-50"
              onClick={() => onChange(value.filter((tag) => tag !== item))}
            >
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          disabled={disabled}
          value={draft}
          placeholder={value.length ? "Add another" : "Type and press Enter"}
          className="min-w-36 flex-1 border-0 bg-transparent px-1 py-1 text-sm outline-none disabled:cursor-not-allowed"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={addDraft}
        />
      </div>
      {helperText && <p className="mt-1.5 text-xs text-muted">{helperText}</p>}
    </div>
  );
}
