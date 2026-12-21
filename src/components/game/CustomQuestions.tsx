"use client";
import { useState } from "react";
import { Plus, Trash2, Lock } from "lucide-react";
import type { RoomState } from "@/lib/game/state";
import { Button, Label, Segmented } from "../ui";
import { apiFetch, ApiError } from "@/lib/client/api";
import { useToast } from "../Providers";

const KINDS = [
  { value: "this_or_that", label: "This or that" }, { value: "know_me", label: "Know me" }, { value: "more_likely", label: "More likely" },
] as const;

/** Private questions — stored per room and readable only by its two members. */
export function CustomQuestions({ state, refresh }: { state: RoomState; refresh: () => Promise<void> }) {
  const toast = useToast();
  const [kind, setKind] = useState<(typeof KINDS)[number]["value"]>("this_or_that");
  const [text, setText] = useState("");
  const [opts, setOpts] = useState(["", "", "", ""]);
  const [busy, setBusy] = useState(false);
  const count = kind === "this_or_that" ? 2 : kind === "know_me" ? 4 : 0;
  const options = opts.slice(0, count).map((o) => o.trim()).filter(Boolean);
  const valid = text.trim().length >= 3 && (kind === "more_likely" || options.length >= 2);

  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      await apiFetch(`/api/rooms/${state.room.code}/questions`, { body: { kind, text: text.trim(), ...(kind === "more_likely" ? {} : { options }) } });
      setText(""); setOpts(["", "", "", ""]); await refresh();
    } catch (err) { toast(err instanceof ApiError ? err.message : "Couldn't add", "error"); }
    finally { setBusy(false); }
  };
  const remove = async (id: string) => {
    try { await apiFetch(`/api/rooms/${state.room.code}/questions?id=${id}`, { method: "DELETE" }); await refresh(); }
    catch (err) { toast(err instanceof ApiError ? err.message : "Couldn't delete", "error"); }
  };

  return (
    <div className="mt-6 border-t border-[var(--line)] pt-5">
      <h3 className="flex items-center gap-2 font-bold"><Lock size={16} className="text-[var(--brand)]" />Your own questions</h3>
      <p className="muted mt-1 text-sm">Only the two of you can see these. Pick the “Our own questions” pack to play them.</p>
      {state.customQuestions.length > 0 && (
        <ul className="mt-3 space-y-2">
          {state.customQuestions.map((q) => (
            <li key={q.id} className="flex items-start gap-3 rounded-xl px-3 py-2.5 text-sm" style={{ background: "var(--surface-2)" }}>
              <span className="min-w-0 flex-1"><span className="font-semibold">{q.text}</span>
                <span className="muted block text-xs">{q.options.join(" · ")}</span></span>
              {q.authorId === state.me.id && (
                <button onClick={() => remove(q.id)} aria-label={`Delete question: ${q.text}`} className="focus-ring muted rounded p-1 hover:text-[var(--p2)]"><Trash2 size={16} /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="mt-4 space-y-3">
        <Segmented label="Question type" value={kind} options={KINDS.map((k) => ({ value: k.value, label: k.label }))} onChange={setKind} />
        <div><Label htmlFor="cq-text">Question</Label>
          <input id="cq-text" className="input" maxLength={200} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={kind === "this_or_that" ? "Our next date night?" : kind === "know_me" ? "What do I order at our café?" : "Who is more likely to forget the keys?"} /></div>
        {count > 0 && (
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: count }, (_, i) => (
              <input key={i} className="input py-2.5" maxLength={60} aria-label={`Option ${i + 1}`} placeholder={`Option ${i + 1}${kind === "know_me" && i >= 2 ? " (optional)" : ""}`}
                value={opts[i]} onChange={(e) => setOpts(opts.map((o, j) => (j === i ? e.target.value : o)))} />
            ))}
          </div>
        )}
        <Button type="submit" variant="secondary" className="w-full" disabled={!valid} loading={busy}><Plus size={18} />Add question</Button>
      </form>
    </div>
  );
}
