"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, UserRound } from "lucide-react";
import { Button, Label, Panel } from "@/components/ui";
import { Avatar } from "@/components/Avatar";
import { AVATARS } from "@/lib/game/schemas";
import { apiFetch, ApiError } from "@/lib/client/api";
import { useToast } from "@/components/Providers";

export function SignIn({ mode, hasSession, next, error }: { mode: "supabase" | "local"; hasSession: boolean; next: string; error?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [nickname, setNickname] = useState("");
  const [avatar, setAvatar] = useState<(typeof AVATARS)[number]>("nova");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  // Supabase: choose a method first, then a profile. Local: profile only (guest).
  const needsMethod = mode === "supabase" && !hasSession;

  const supa = async () => (await import("@/lib/supabase/client")).supabaseBrowser();
  const redirectTo = () => `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  const google = async () => {
    setBusy("google");
    const { error } = await (await supa()).auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
    if (error) { toast(error.message, "error"); setBusy(null); }
  };
  const magic = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy("email");
    const { error } = await (await supa()).auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
    setBusy(null);
    if (error) toast(error.message, "error"); else setSent(true);
  };
  const guestSupabase = async () => {
    setBusy("guest");
    const { error } = await (await supa()).auth.signInAnonymously();
    setBusy(null);
    if (error) toast(error.message.includes("disabled") ? "Guest play is switched off in Supabase (enable Anonymous sign-ins)." : error.message, "error");
    else router.refresh();
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy("profile");
    try {
      if (mode === "local") await apiFetch("/api/auth/guest", { body: { nickname: nickname.trim(), avatar } });
      else await apiFetch("/api/profile", { method: "PUT", body: { nickname: nickname.trim(), avatar } });
      router.replace(next); router.refresh();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Couldn't save your profile", "error"); setBusy(null);
    }
  };

  if (needsMethod) {
    return (
      <Panel>
        <h1 className="display-wide text-3xl font-bold">Sign in to play</h1>
        <p className="muted mt-2">Your stats and game history follow you across devices.</p>
        {error && <p className="mt-4 rounded-xl px-4 py-3 text-sm" style={{ background: "var(--surface-2)", color: "var(--p2)" }}>{error}</p>}
        <div className="mt-6 space-y-3">
          <Button className="w-full" size="lg" variant="secondary" onClick={google} loading={busy === "google"}>
            <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
            Continue with Google
          </Button>
          {sent ? (
            <p className="rounded-xl px-4 py-3 text-sm" style={{ background: "var(--surface-2)" }}>Check {email} for a sign-in link.</p>
          ) : (
            <form onSubmit={magic} className="flex gap-2">
              <input className="input" type="email" required placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" />
              <Button type="submit" variant="secondary" loading={busy === "email"} aria-label="Email me a sign-in link"><Mail size={18} /></Button>
            </form>
          )}
          <div className="flex items-center gap-3 py-2 text-sm muted"><span className="h-px flex-1 bg-[var(--line)]" />or<span className="h-px flex-1 bg-[var(--line)]" /></div>
          <Button className="w-full" size="lg" onClick={guestSupabase} loading={busy === "guest"}><UserRound size={20} />Play as a guest</Button>
        </div>
      </Panel>
    );
  }

  return (
    <Panel>
      <h1 className="display-wide text-3xl font-bold">{mode === "local" ? "Jump in as a guest" : "Pick your player"}</h1>
      <p className="muted mt-2">This is how your opponent will see you.</p>
      <form onSubmit={saveProfile} className="mt-6 space-y-6">
        <div>
          <Label htmlFor="nick">Nickname</Label>
          <input id="nick" className="input text-lg" autoFocus maxLength={20} minLength={2} required
            pattern="[A-Za-z0-9 _.\-]+" title="Letters, numbers, spaces, _ . -"
            placeholder="e.g. Mugdha" value={nickname} onChange={(e) => setNickname(e.target.value)} />
        </div>
        <div>
          <Label>Avatar</Label>
          <div role="radiogroup" aria-label="Avatar" className="grid grid-cols-4 gap-3">
            {AVATARS.map((a) => (
              <button type="button" key={a} role="radio" aria-checked={avatar === a} aria-label={a} onClick={() => setAvatar(a)}
                className="focus-ring grid place-items-center rounded-2xl py-3 transition"
                style={{ background: avatar === a ? "var(--surface-2)" : "transparent", outline: avatar === a ? "2px solid var(--brand)" : "none" }}>
                <Avatar avatar={a} size={48} />
              </button>
            ))}
          </div>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={busy === "profile"} disabled={nickname.trim().length < 2}>
          {mode === "local" ? "Start playing" : "Save and continue"}
        </Button>
        {mode === "local" && (
          <p className="muted text-xs leading-relaxed">Local mode: Google and email sign-in turn on once Supabase is configured (see README).</p>
        )}
      </form>
    </Panel>
  );
}
