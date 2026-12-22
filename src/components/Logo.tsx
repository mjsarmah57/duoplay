import Link from "next/link";
export function Mark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <defs>
        <linearGradient id="dpb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4a6ee6" /><stop offset="1" stopColor="#2346b8" /></linearGradient>
        <radialGradient id="dpr" cx=".38" cy=".32" r=".8"><stop offset="0" stopColor="#f0675e" /><stop offset=".6" stopColor="#d6382f" /><stop offset="1" stopColor="#8e1f19" /></radialGradient>
        <radialGradient id="dpy" cx=".38" cy=".32" r=".8"><stop offset="0" stopColor="#ffd77a" /><stop offset=".6" stopColor="#f1b12a" /><stop offset="1" stopColor="#a0700c" /></radialGradient>
      </defs>
      <rect y="2" width="40" height="38" rx="11" fill="#17338f" />
      <rect width="40" height="37" rx="11" fill="url(#dpb)" />
      <circle cx="14.5" cy="18.5" r="8.2" fill="url(#dpr)" />
      <circle cx="25.5" cy="18.5" r="8.2" fill="url(#dpy)" />
    </svg>
  );
}
export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="focus-ring flex items-center gap-2.5 rounded-lg" aria-label="DuoPlay home">
      <Mark /><span className="display-wide text-2xl font-semibold">DuoPlay</span>
    </Link>
  );
}
