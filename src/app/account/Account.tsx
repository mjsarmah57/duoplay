"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Trash2, LogOut } from "lucide-react";
import { Button, Label, Panel } from "@/components/ui";
import { Avatar } from "@/components/Avatar";
import { AVATARS } from "@/lib/game/schemas";
import { apiFetch, ApiError } from "@/lib/client/api";
import { useToast } from "@/components/Providers";

type AvatarId = (typeof AVATARS)[number];

export function Account({ profile, isGuest, email }: { profile: { nickname: string; avatar: string }; isGuest: boolean; email: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [nickname, setNickname] = useState(profile.nickname);
  const [avatar, setAvatar] = useState<AvatarId>(profile.avatar as AvatarId);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const dirty = nickname.trim() !== profile.nickname || avatar !== profile.avatar;

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try { await apiFetch("/api/profile", { method: "PUT", body: { nickname: nickname.trim(), avatar } }); toast("Profile saved", "success"); router.refresh(); }
    catch (err) { toast(err instanceof ApiError ? err.message : "Couldn't save your profile", "error"); }
    finally { setSaving(false); }
  };
  const signOut = async () => { await fetch("/api/auth/signout", { method: "POST" }); router.push("/"); router.refresh(); };

  return (
    <div className="space-y-6 pt-2">
      <h1 className="display-wide text-4xl font-semibold">Your account</h1>

      <Panel>
        <div className="flex items-center gap-4">
          <Avatar avatar={avatar} size={64} />
          <div className="min-w-0">
            <p className="display truncate text-2xl font-semibold">{nickname.trim() || profile.nickname}</p>
            <p className="muted truncate text-sm">{isGuest ? "Guest player on this device" : email ? `Signed in as ${email}` : "Signed in"}</p>
          </div>
        </div>
        <form onSubmit={save} className="mt-6 space-y-5">
          <div>
            <Label htmlFor="acct-nick">Nickname</Label>
            <input id="acct-nick" className="input text-lg" maxLength={20} minLength={2} required
              pattern="[A-Za-z0-9 _.\-]+" title="Letters, numbers, spaces, _ . -" value={nickname} onChange={(e) => setNickname(e.target.value)} />
          </div>
          <div>
            <Label>Avatar</Label>
            <div role="radiogroup" aria-label="Avatar" className="grid grid-cols-4 gap-3 sm:grid-cols-8">
              {AVATARS.map((a) => (
                <button type="button" key={a} role="radio" aria-checked={avatar === a} aria-label={a} onClick={() => setAvatar(a)}
                  className="focus-ring grid place-items-center rounded-2xl py-2.5 transition"
                  style={avatar === a ? { background: "var(--surface-2)", boxShadow: "inset 0 0 0 3px var(--brand), inset 0 2px 5px rgb(var(--shadow) / .3)" } : undefined}>
                  <Avatar avatar={a} size={42} />
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={!dirty || nickname.trim().length < 2} loading={saving}>Save changes</Button>
            <Button type="button" variant="secondary" onClick={signOut}><LogOut size={18} />Sign out</Button>
          </div>
        </form>
      </Panel>

      <Panel className="!border-[color-mix(in_srgb,var(--danger)_45%,var(--line))]">
        <h2 className="display text-xl font-semibold">Delete account</h2>
        <p className="muted mt-1">
          Permanently erase your profile, friends, chat messages and stats. {isGuest ? "Your guest session on this device ends too." : "Your sign-in is removed as well."}
        </p>
        <Button variant="danger" className="mt-4" onClick={() => setConfirming(true)}><Trash2 size={18} />Delete my account…</Button>
      </Panel>

      <AnimatePresence>{confirming && <ConfirmDelete isGuest={isGuest} onClose={() => setConfirming(false)} />}</AnimatePresence>
    </div>
  );
}

function ConfirmDelete({ isGuest, onClose }: { isGuest: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc);
  }, [busy, onClose]);

  const remove = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await apiFetch<{ forfeited: number }>("/api/account", { method: "DELETE", body: { confirm: typed } });
      toast(r.forfeited ? "Account deleted. Your game in progress was forfeited." : "Your account was deleted.", "success");
      router.replace("/"); router.refresh();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Couldn't delete your account", "error"); setBusy(false);
    }
  };

  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-end bg-black/60 sm:place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={() => !busy && onClose()}>
      <motion.form role="dialog" aria-modal="true" aria-labelledby="del-title" onSubmit={remove} onClick={(e) => e.stopPropagation()}
        initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }}
        className="surface w-full max-w-md rounded-t-3xl p-6 !shadow-2xl sm:rounded-3xl">
        <h2 id="del-title" className="display text-2xl font-semibold">Delete your account?</h2>
        <p className="mt-1 font-semibold" style={{ color: "var(--danger)" }}>This can't be undone.</p>
        <ul className="muted mt-4 list-disc space-y-2 pl-5 text-sm">
          <li>Your nickname, avatar, friends, chat messages, custom questions and stats are erased.</li>
          <li>If you're in a game right now, it's forfeited to your opponent.</li>
          <li>Finished games stay in your opponents' history as “Deleted player”, so their sealed results can still be verified.</li>
          <li>{isGuest ? "This device's guest session ends." : "Your Google or email sign-in is removed. Signing in again later starts a new, empty account."}</li>
        </ul>
        <label htmlFor="del-confirm" className="mt-5 block text-sm font-semibold">Type <span className="font-mono">DELETE</span> to confirm</label>
        <input id="del-confirm" ref={input} className="input mt-2 font-mono tracking-widest" autoComplete="off" autoCapitalize="characters" spellCheck={false}
          value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} placeholder="DELETE" />
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
          <Button type="button" variant="secondary" className="w-full sm:flex-1" onClick={onClose} disabled={busy}>Keep my account</Button>
          <Button type="submit" variant="danger" className="w-full sm:flex-1" disabled={typed !== "DELETE"} loading={busy}>Delete my account</Button>
        </div>
      </motion.form>
    </motion.div>
  );
}
