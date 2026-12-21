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
        "focus-ring inline-flex select-none items-center justify-center gap-2 font-semibold transition active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50",
        size === "lg" && "h-14 rounded-2xl px-7 text-lg", size === "md" && "h-11 rounded-xl px-5", size === "sm" && "h-9 rounded-lg px-3 text-sm",
        variant === "primary" && "bg-[var(--brand)] text-white hover:brightness-110",
        variant === "secondary" && "surface hover:border-[var(--brand)]",
        variant === "ghost" && "muted hover:text-[var(--text)]",
        variant === "danger" && "border border-[var(--p2)] text-[var(--p2)] hover:bg-[var(--p2)] hover:text-white",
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
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl p-1" style={{ background: "var(--surface-2)" }}>
      {options.map((o) => (
        <button key={String(o.value)} role="radio" aria-checked={o.value === value} disabled={disabled}
          onClick={() => onChange(o.value)}
          className={clsx("focus-ring rounded-lg px-3.5 py-1.5 text-sm font-semibold transition disabled:opacity-50",
            o.value === value ? "bg-[var(--brand)] text-white" : "muted hover:text-[var(--text)]")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
