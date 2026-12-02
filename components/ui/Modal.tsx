"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

interface Props {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  size?: "md" | "lg";
  manageFocus?: boolean;
}

const widths: Record<"md" | "lg", string> = {
  md: "max-w-lg",
  lg: "max-w-2xl",
};

export function Modal({
  open, title, subtitle, onClose, children, size = "md", manageFocus = false,
}: Props) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !manageFocus || !panel) return;

    const previousFocus = document.activeElement;
    closeRef.current?.focus();

    function keepFocusInside(e: KeyboardEvent) {
      if (e.key !== "Tab" || !panel) return;
      const tabbable = Array.from(panel.querySelectorAll<HTMLElement>(
        "button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]"
      )).filter((element) => element.tabIndex >= 0 && element.getClientRects().length > 0);
      const first = tabbable[0];
      const last = tabbable[tabbable.length - 1];
      const active = document.activeElement;
      if (!panel.contains(active) || (e.shiftKey ? active === first : active === last)) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    }

    document.addEventListener("keydown", keepFocusInside);
    return () => {
      document.removeEventListener("keydown", keepFocusInside);
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, [open, manageFocus]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-6"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        className={`max-h-[88vh] w-full ${widths[size]} overflow-auto rounded-[18px] bg-white p-7`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1 flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-[22px] font-medium">{title}</h2>
          <button ref={closeRef} onClick={onClose} aria-label="Close" className="text-xl text-black/40">
            ✕
          </button>
        </div>
        {subtitle && <p className="mb-5 text-sm text-black/50">{subtitle}</p>}
        {children}
      </div>
    </div>
  );
}
