"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import { Logo } from "./Logo";
import { ThemeToggle, SoundToggle } from "./Toggles";
import { Avatar } from "./Avatar";

export function AppHeader({ profile }: { profile?: { nickname: string; avatar: string } | null }) {
  const router = useRouter();
  const path = usePathname();
  const nav = [["/dashboard", "Play"], ["/history", "History"], ["/leaderboard", "Leaderboard"], ["/friends", "Friends"]];
  const signOut = async () => {
    await fetch("/api/auth/signout", { method: "POST" });
    router.push("/"); router.refresh();
  };
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 sm:px-6">
      <div className="flex items-center gap-6">
        <Logo href={profile ? "/dashboard" : "/"} />
        {profile && (
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {nav.map(([href, label]) => (
              <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
                className={`focus-ring rounded-lg px-3 py-2 text-sm font-semibold ${path === href ? "text-[var(--text)]" : "muted hover:text-[var(--text)]"}`}>{label}</Link>
            ))}
          </nav>
        )}
      </div>
      <div className="flex items-center gap-1">
        <SoundToggle /><ThemeToggle />
        {profile && (
          <>
            <Link href="/account" aria-label="Your account" aria-current={path === "/account" ? "page" : undefined}
              className="focus-ring ml-2 flex items-center gap-2 rounded-xl px-1.5 py-1 text-sm font-medium hover:bg-[var(--surface-2)]">
              <Avatar avatar={profile.avatar} size={30} /><span className="hidden sm:inline">{profile.nickname}</span></Link>
            <button onClick={signOut} aria-label="Sign out" className="focus-ring muted grid h-10 w-10 place-items-center rounded-xl hover:text-[var(--text)]"><LogOut size={18} /></button>
          </>
        )}
      </div>
      {profile && !path.startsWith("/room") && (
        <nav className="surface fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex justify-around rounded-2xl py-1.5 shadow-xl shadow-black/30 md:hidden" aria-label="Main">
          {nav.map(([href, label]) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
              className={`focus-ring rounded-lg px-3 py-2 text-xs font-semibold ${path === href ? "text-[var(--link)]" : "muted"}`}>{label}</Link>
          ))}
        </nav>
      )}
    </header>
  );
}
