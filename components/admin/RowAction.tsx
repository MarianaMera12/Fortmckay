import type { ButtonHTMLAttributes } from "react";

const base =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

const styles = {
  primary: "border-blue bg-blue text-ink hover:brightness-95",
  secondary: "border-black/15 bg-white text-ink hover:border-blue hover:bg-blue/15",
};

/** Compact button for the actions column of the Golf admin tables. */
export function RowAction({
  variant = "primary",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof styles }) {
  return <button type="button" {...rest} className={`${base} ${styles[variant]}`} />;
}
