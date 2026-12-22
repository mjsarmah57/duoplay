"use client";
import { forwardRef } from "react";
import { Loader2 } from "lucide-react";
import clsx from "./clsx";

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "md" | "lg" | "sm"; loading?: boolean;
};
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = "primary", size = "md", loading, className, children, disabled, ...rest }, ref) {
  return (
    <button ref={ref} disabled={disabled || loading} {...rest}
      className={clsx(
        "focus-ring inline-flex select-none items-center justify-center gap-2 font-bold disabled:cursor-not-allowed",
        size === "lg" && "h-14 rounded-2xl px-7 text-lg", size === "md" && "h-11 rounded-xl px-5", size === "sm" && "h-9 rounded-lg px-3 text-sm",
        variant === "primary" && "btn-toy",
        variant === "secondary" && "btn-tray disabled:opacity-50",
        variant === "ghost" && "muted transition hover:text-[var(--text)] disabled:opacity-40",
        variant === "danger" && "btn-toy [--b:var(--p1)] [--b-edge:var(--p1-edge)]",
        className)}>
      {loading && <Loader2 size={18} className="animate-spin" />}{children}
    </button>
  );
});

export function Panel({ className, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("surface rounded-3xl p-5 sm:p-6", className)} {...rest} />;
}

export function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return <label htmlFor={htmlFor} className="mb-2 block text-sm font-medium muted">{children}</label>;
}

export function Segmented<T extends string | number>({ value, options, onChange, label, disabled }:
  { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="well inline-flex rounded-xl p-1">
      {options.map((o) => (
        <button key={String(o.value)} role="radio" aria-checked={o.value === value} disabled={disabled}
          onClick={() => onChange(o.value)}
          className={clsx("focus-ring rounded-lg px-3.5 py-1.5 text-sm font-semibold transition disabled:opacity-50",
            o.value === value ? "surface !border-transparent text-[var(--text)]" : "muted hover:text-[var(--text)]")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
