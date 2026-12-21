"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MessageCircle, Send, X } from "lucide-react";
import type { RoomState } from "@/lib/game/state";
import { apiFetch, ApiError } from "@/lib/client/api";
import { useToast } from "../Providers";

/** In-game chat. Messages render as plain text (React escapes them). */
export function Chat({ state, refresh }: { state: RoomState; refresh: () => Promise<void> }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [seen, setSeen] = useState(state.chat.length);
  const list = useRef<HTMLDivElement>(null);
  const names = Object.fromEntries(state.players.map((p) => [p.id, p.id === state.me.id ? "You" : p.nickname]));
  const unread = open ? 0 : state.chat.filter((m) => m.userId !== state.me.id).length - Math.min(seen, state.chat.filter((m) => m.userId !== state.me.id).length);
  useEffect(() => { if (open) { setSeen(state.chat.filter((m) => m.userId !== state.me.id).length); list.current?.scrollTo({ top: 1e6 }); } }, [open, state.chat, state.me.id]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim(); if (!body) return;
    setText("");
    try { await apiFetch(`/api/rooms/${state.room.code}/chat`, { body: { body } }); await refresh(); }
    catch (err) { setText(body); toast(err instanceof ApiError ? err.message : "Message not sent", "error"); }
  };

  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={`Open chat${unread > 0 ? `, ${unread} unread` : ""}`}
        className="focus-ring fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-5 z-30 grid h-14 w-14 place-items-center rounded-full bg-[var(--brand)] text-white shadow-xl shadow-violet-900/40">
        <MessageCircle size={24} />
        {unread > 0 && <span className="absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full bg-[var(--p2)] px-1.5 text-xs font-bold">{unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.aside role="dialog" aria-label="Chat" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }}
            className="surface fixed inset-x-3 bottom-3 z-40 flex h-[60vh] max-h-[32rem] flex-col rounded-3xl shadow-2xl shadow-black/40 sm:inset-x-auto sm:right-5 sm:w-96">
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <span className="font-bold">Chat</span>
              <button onClick={() => setOpen(false)} aria-label="Close chat" className="focus-ring muted rounded-lg p-1 hover:text-[var(--text)]"><X size={20} /></button>
            </div>
            <div ref={list} className="flex-1 space-y-2 overflow-y-auto px-4 py-3" aria-live="polite">
              {state.chat.length === 0 && <p className="muted pt-8 text-center text-sm">Say hi 👋</p>}
              {state.chat.map((m) => {
                const mine = m.userId === state.me.id;
                return (
                  <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                    <span className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2"
                      style={{ background: mine ? "var(--brand)" : "var(--surface-2)", color: mine ? "#fff" : undefined }}>{m.body}</span>
                    <span className="muted mt-0.5 text-[11px]">{names[m.userId] ?? "Player"} · {new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                  </div>
                );
              })}
            </div>
            <form onSubmit={send} className="flex gap-2 border-t border-[var(--line)] p-3">
              <label htmlFor="chat-input" className="sr-only">Message</label>
              <input id="chat-input" className="input py-2.5" maxLength={300} autoComplete="off" placeholder="Message" value={text} onChange={(e) => setText(e.target.value)} />
              <button type="submit" aria-label="Send" disabled={!text.trim()} className="focus-ring grid w-12 shrink-0 place-items-center rounded-xl bg-[var(--brand)] text-white disabled:opacity-50"><Send size={18} /></button>
            </form>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
