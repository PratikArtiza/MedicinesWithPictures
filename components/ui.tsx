"use client";

import { CircleCheck, Info, OctagonAlert, TriangleAlert } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { Severity } from "@/lib/types";

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  variant = "primary",
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const styles: Record<Variant, string> = {
    primary: "bg-brand-700 text-white hover:bg-brand-900 disabled:bg-slate-300 disabled:text-slate-600",
    secondary: "bg-white text-brand-900 ring-1 ring-slate-300 hover:bg-brand-50 disabled:opacity-50",
    ghost: "text-brand-700 hover:bg-brand-50 disabled:opacity-50",
    danger: "bg-red-700 text-white hover:bg-red-800",
  };
  return (
    <button
      type="button"
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed",
        styles[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("rounded-2xl bg-white shadow-sm ring-1 ring-slate-200", className)}>{children}</div>;
}

export const SEVERITY_STYLE: Record<Severity, { chip: string; border: string; label: string }> = {
  ok: { chip: "bg-emerald-50 text-emerald-800 ring-emerald-200", border: "border-l-emerald-500", label: "OK" },
  info: { chip: "bg-sky-50 text-sky-800 ring-sky-200", border: "border-l-sky-500", label: "Note" },
  warning: { chip: "bg-amber-50 text-amber-900 ring-amber-300", border: "border-l-amber-500", label: "Check" },
  danger: { chip: "bg-red-50 text-red-800 ring-red-300", border: "border-l-red-600", label: "Alert" },
};

export function SeverityIcon({ severity, className = "h-4 w-4" }: { severity: Severity; className?: string }) {
  if (severity === "danger") return <OctagonAlert className={className} aria-hidden />;
  if (severity === "warning") return <TriangleAlert className={className} aria-hidden />;
  if (severity === "info") return <Info className={className} aria-hidden />;
  return <CircleCheck className={className} aria-hidden />;
}

export function StatusChip({ severity, children }: { severity: Severity; children?: ReactNode }) {
  const s = SEVERITY_STYLE[severity];
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1", s.chip)}>
      <SeverityIcon severity={severity} className="h-3.5 w-3.5" />
      {children ?? s.label}
    </span>
  );
}

export function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700", className)}>
      {children}
    </span>
  );
}
