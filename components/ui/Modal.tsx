"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";

interface Props {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  size?: "md" | "lg";
  headerTone?: "light" | "dark";
  manageFocus?: boolean;
}

const widths: Record<"md" | "lg", string> = {
  md: "max-w-lg",
  lg: "max-w-2xl",
};

export function Modal({
  open, title, subtitle, onClose, children, size = "md", headerTone = "light", manageFocus = false,
}: Props) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const dark = headerTone === "dark";
  const trapFocus = dark || manageFocus;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !trapFocus) return;
    const previous = document.activeElement;
    (manageFocus ? closeButton.current : panel.current)?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [open, trapFocus, manageFocus]);

  if (!open) return null;

  function keepFocus(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!trapFocus || event.key !== "Tab") return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
      "a[href], button, input, select, textarea, [tabindex]",
    )).filter((control) => control.tabIndex >= 0 && !control.matches(":disabled") && control.getClientRects().length);
    const first = controls[0];
    const last = controls[controls.length - 1];
    const active = document.activeElement;
    if (!first || !last) {
      event.preventDefault();
      panel.current?.focus();
    } else if (event.shiftKey && (active === first || active === panel.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        ref={panel}
        tabIndex={trapFocus ? -1 : undefined}
        className={`max-h-[92dvh] w-full ${widths[size]} overflow-auto rounded-[18px] bg-white ${dark ? "outline-none" : "p-5 sm:p-7"}`}
        onKeyDown={keepFocus}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`flex items-start justify-between gap-4 ${dark ? "bg-sidebar px-5 py-4 text-white sm:px-6" : "mb-1"}`}>
          <h2 id={titleId} className={dark ? "font-display text-2xl font-semibold" : "text-[22px] font-medium"}>{title}</h2>
          <button ref={closeButton} type="button" onClick={onClose} aria-label="Close"
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${dark ? "text-white/80 hover:bg-white/10" : "text-black/45 hover:bg-black/5"}`}>
            <X size={20} aria-hidden />
          </button>
        </div>
        {subtitle && <p className={`mb-5 text-sm text-black/50 ${dark ? "px-5 pt-4 sm:px-6" : ""}`}>{subtitle}</p>}
        {children}
      </div>
    </div>
  );
}
