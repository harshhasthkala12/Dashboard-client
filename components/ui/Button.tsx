import type { ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary";
};

export function Button({
  className = "",
  variant = "primary",
  ...props
}: ButtonProps) {
  const variantStyles =
    variant === "primary"
      ? "border-primary bg-primary text-white hover:border-primary-hover hover:bg-primary-hover"
      : "border-border bg-surface text-foreground hover:bg-background";

  return (
    <button
      className={`inline-flex min-h-10 items-center justify-center rounded-md border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 ${variantStyles} ${className}`}
      {...props}
    />
  );
}
