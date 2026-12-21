import Link from "next/link";
export function Mark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <defs><linearGradient id="dpg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#22D3EE" /><stop offset=".5" stopColor="#8B5CF6" /><stop offset="1" stopColor="#EC4899" /></linearGradient></defs>
      <rect width="40" height="40" rx="12" fill="url(#dpg)" />
      <circle cx="15" cy="20" r="7" fill="none" stroke="#fff" strokeWidth="3.2" />
      <circle cx="25" cy="20" r="7" fill="none" stroke="#fff" strokeWidth="3.2" />
    </svg>
  );
}
export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="focus-ring flex items-center gap-2.5 rounded-lg" aria-label="DuoPlay home">
      <Mark /><span className="display-wide text-xl font-bold">DuoPlay</span>
    </Link>
  );
}
