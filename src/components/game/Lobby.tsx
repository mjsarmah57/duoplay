"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Copy, Check, Share2, LogOut, Crown, Wifi, WifiOff, Play } from "lucide-react";
import type { RoomState } from "@/lib/game/state";
import { Button, Panel } from "../ui";
import { Avatar } from "../Avatar";
import { RoomConfigForm, type RoomConfig } from "../CreateRoom";
import { apiFetch, ApiError } from "@/lib/client/api";
import { useToast } from "../Providers";
import { play } from "@/lib/client/fx";
import { Chat } from "./Chat";
import { CustomQuestions } from "./CustomQuestions";
import { gameName } from "@/lib/game/catalog";
import { Bulb } from "./materials";
import { tileStyle } from "./SecretGames";

export function Lobby({ state, refresh }: { state: RoomState; refresh: () => Promise<void> }) {
  const toast = useToast(); const router = useRouter();
  const { room, players, me } = state;
  const isHost = room.hostId === me.id;
  const mine = players.find((p) => p.id === me.id)!;
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [cfg, setCfg] = useState<RoomConfig>({ gameType: room.gameType as "number", bestOf: room.bestOf as 3, settings: room.settings as Record<string, number> });
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (!dirty) setCfg({ gameType: room.gameType as "number", bestOf: room.bestOf as 3, settings: room.settings as Record<string, number> }); }, [room, dirty]);
  const [count, setCount] = useState(players.length);
  useEffect(() => { if (players.length > count) play("join"); setCount(players.length); }, [players.length, count]);

  const link = typeof window !== "undefined" ? `${location.origin}/join/${room.inviteToken}` : "";
  const shareText = `Play ${gameName(room.gameType)} with me on DuoPlay! Room code ${room.code}: ${link}`;
  const copy = async (what: "link" | "code") => {
    try { await navigator.clipboard.writeText(what === "link" ? link : room.code); setCopied(what); setTimeout(() => setCopied(null), 1800); }
    catch { toast("Couldn't copy — select it manually", "error"); }
  };
  const act = async (name: string, fn: () => Promise<unknown>) => {
    setBusy(name);
    try { await fn(); await refresh(); } catch (e) { toast(e instanceof ApiError ? e.message : "Something went wrong", "error"); }
    finally { setBusy(null); }
  };
  const saveSettings = () => act("save", async () => {
    await apiFetch(`/api/rooms/${room.code}/settings`, { method: "PUT", body: { gameType: cfg.gameType, bestOf: cfg.bestOf, settings: pickSettings(cfg) } });
    setDirty(false); toast("Settings saved — both players need to ready up again", "success");
  });
  const leave = () => act("leave", async () => {
    if (!confirm("Leave this room?")) return;
    await apiFetch(`/api/rooms/${room.code}/leave`, { method: "POST" }); router.push("/dashboard");
  });
  const both = players.length === 2 && players.every((p) => p.ready);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <div className="space-y-5">
        <Panel>
          <p className="muted text-sm font-medium">Room code</p>
          <button onClick={() => copy("code")} className="focus-ring mt-2 flex items-center gap-3 rounded-xl" aria-label="Copy room code" data-testid="room-code">
            <span className="flex gap-1.5 sm:gap-2">{room.code.split("").map((ch, i) => (
              <span key={i} className="display grid h-14 w-11 place-items-center rounded-md text-3xl font-semibold sm:h-16 sm:w-12 sm:text-4xl" style={tileStyle("fresh")}>{ch}</span>
            ))}</span>
            <span className="sr-only">{room.code}</span>
            {copied === "code" ? <Check className="text-[var(--felt)]" /> : <Copy size={20} className="muted" />}
          </button>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => copy("link")}>{copied === "link" ? <Check size={18} /> : <Copy size={18} />}{copied === "link" ? "Link copied" : "Copy invite link"}</Button>
            <a className="focus-ring btn-toy inline-flex h-11 items-center gap-2 rounded-xl px-5 font-bold [--b-edge:#128c4a] [--b-ink:#073b1d] [--b:#25D366]"
              href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M17.5 14.4c-.3-.1-1.8-.9-2-1s-.5-.1-.7.1-.8 1-1 1.2-.4.2-.7.1a8.2 8.2 0 01-4-3.5c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-1-2.2c-.2-.6-.5-.5-.7-.5h-.6a1.1 1.1 0 00-.8.4 3.4 3.4 0 00-1 2.5 5.9 5.9 0 001.2 3.1 13.4 13.4 0 005.2 4.6c1.9.8 2.7.9 3.6.7a3.1 3.1 0 002-1.4 2.5 2.5 0 00.2-1.4c-.1-.1-.3-.2-.6-.3zM12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2z"/></svg>
              WhatsApp</a>
            {typeof navigator !== "undefined" && "share" in navigator && (
              <Button variant="secondary" onClick={() => navigator.share({ title: "DuoPlay", text: shareText }).catch(() => {})} aria-label="Share"><Share2 size={18} /></Button>
            )}
          </div>
        </Panel>

        <Panel>
          <div className="grid grid-cols-2 gap-3" data-testid="seats">
            {[1, 2].map((seat) => {
              const p = players.find((x) => x.seat === seat);
              const color = seat === 1 ? "var(--p1)" : "var(--p2)";
              return p ? (
                <motion.div key={p.id} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  className="well flex flex-col items-center rounded-2xl p-4 text-center" style={{ boxShadow: `inset 0 3px 0 ${color}, inset 0 2px 6px rgb(var(--shadow) / .25)` }}>
                  <Avatar avatar={p.avatar} size={60} />
                  <span className="mt-3 flex items-center gap-1.5 font-bold">{p.isHost && <Crown size={14} style={{ color }} aria-label="Host" />}{p.nickname}{p.id === me.id && <span className="muted font-normal">(you)</span>}</span>
                  <span className="mt-1 flex items-center gap-1 text-xs muted">{p.connected ? <><Wifi size={12} />Connected</> : <><WifiOff size={12} />Reconnecting…</>}</span>
                  <span className="mt-3 flex items-center gap-2 text-xs font-bold" style={{ color: p.ready ? "var(--text)" : "var(--muted)" }}>
                    <Bulb lit={p.ready} color={seat === 1 ? "#d6382f" : "#f1b12a"} size={12} />
                    <span data-testid={`ready-${seat}`}>{p.ready ? "Ready" : "Not ready"}</span></span>
                </motion.div>
              ) : (
                <div key={seat} className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--line)] p-4 text-center">
                  <motion.span animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 2 }} className="well h-[60px] w-[60px] rounded-full" />
                  <span className="mt-3 font-semibold muted">Waiting for player 2</span>
                  <span className="mt-1 text-xs muted">Share the code or link</span>
                </div>
              );
            })}
          </div>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <Button size="lg" variant={mine.ready ? "secondary" : "primary"} className="w-full sm:flex-1" loading={busy === "ready"}
              onClick={() => act("ready", () => apiFetch(`/api/rooms/${room.code}/ready`, { body: { ready: !mine.ready } }))}>
              {mine.ready ? "I'm not ready" : "I'm ready"}
            </Button>
            {isHost && (
              <Button size="lg" className="w-full sm:flex-1" disabled={!both || dirty} loading={busy === "start"}
                onClick={() => act("start", () => apiFetch(`/api/rooms/${room.code}/start`, { method: "POST" }))}><Play size={20} />Start game</Button>
            )}
          </div>
          <p className="muted mt-3 text-center text-sm">
            {players.length < 2 ? "The game starts once a second player joins and you're both ready." :
              !both ? "Waiting for both players to be ready." : isHost ? (dirty ? "Save your settings first." : "Everyone's ready.") : "Waiting for the host to start."}
          </p>
        </Panel>
      </div>

      <Panel>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="display text-2xl font-semibold">Game settings</h2>
          {!isHost && <span className="muted text-sm">Only the host can change these</span>}
        </div>
        <RoomConfigForm value={cfg} onChange={(v) => { setCfg(v); setDirty(true); }} disabled={!isHost} />
        {room.gameType === "couple" && <CustomQuestions state={state} refresh={refresh} />}
        {isHost && dirty && <Button className="mt-5 w-full" onClick={saveSettings} loading={busy === "save"}>Save settings</Button>}
        <div className="mt-8 border-t border-[var(--line)] pt-5">
          <Button variant="ghost" onClick={leave} loading={busy === "leave"}><LogOut size={18} />Leave room</Button>
        </div>
      </Panel>
      <Chat state={state} refresh={refresh} />
    </div>
  );
}

function pickSettings(cfg: RoomConfig) {
  // the server adds derived fields (threshold, hints) — send back only editable ones
  const { threshold: _t, hints: _h, ...rest } = cfg.settings as Record<string, unknown>;
  if (!["number", "color", "word", "codebreaker"].includes(cfg.gameType)) delete rest.attempts;
  if (cfg.gameType === "codebreaker" && rest.mode !== "colors") delete rest.colors;
  return rest;
}
