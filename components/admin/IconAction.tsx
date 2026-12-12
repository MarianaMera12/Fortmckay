import type { ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  /** Shown as the tooltip and read by screen readers, since the button has no text. */
  label: string;
  danger?: boolean;
}

/** Icon-only button for the actions column of the Gym admin tables. */
export function IconAction({ icon: Icon, label, danger = false, ...rest }: Props) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...rest}
      className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border bg-white transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
        danger
          ? "border-danger/30 text-danger hover:border-danger hover:bg-danger hover:text-white"
          : "border-black/10 text-ink hover:border-gold hover:bg-gold/15"
      }`}
    >
      <Icon size={18} aria-hidden />
    </button>
  );
}
