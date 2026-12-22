"use client";
import { Loader2, UserPlus, Check, X, Users } from "lucide-react";
import { Panel, Button } from "@/components/ui";
import { Avatar } from "@/components/Avatar";
import { useFetch } from "@/lib/client/useFetch";
import { apiFetch, ApiError } from "@/lib/client/api";
import { useToast } from "@/components/Providers";

type P = { id: string; nickname: string; avatar: string; games: number; myWins: number; compatibility: number | null };
type Data = { friends: P[]; incoming: P[]; outgoing: P[]; suggestions: P[] };

export function Friends() {
  const toast = useToast();
  const { data, error, reload } = useFetch<Data>("/api/friends");
  const act = async (method: string, body: object, ok: string) => {
    try { await apiFetch("/api/friends", { method, body }); toast(ok, "success"); await reload(); }
    catch (e) { toast(e instanceof ApiError ? e.message : "Something went wrong", "error"); }
  };
  if (error) return <p className="mt-10 text-center" style={{ color: "var(--danger)" }}>{error}</p>;
  if (!data) return <Loader2 className="mx-auto mt-20 animate-spin text-[var(--link)]" size={32} aria-label="Loading" />;
  const Row = ({ p, children }: { p: P; children?: React.ReactNode }) => (
    <li className="flex items-center gap-3 py-3">
      <Avatar avatar={p.avatar} size={40} />
      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.nickname}</span>
        <span className="muted text-sm">{p.games ? `${p.games} games · you won ${p.myWins}${p.compatibility != null ? ` · ${p.compatibility}% in sync` : ""}` : "No games together yet"}</span></span>
      {children}
    </li>
  );
  return (
    <>
      <h1 className="display-wide mt-4 text-4xl font-semibold">Friends</h1>
      {data.incoming.length > 0 && (
        <Panel className="mt-6"><h2 className="font-bold">Requests</h2>
          <ul className="divide-y divide-[var(--line)]">{data.incoming.map((p) => (
            <Row key={p.id} p={p}>
              <Button size="sm" onClick={() => act("PUT", { userId: p.id, accept: true }, `You and ${p.nickname} are friends`)}><Check size={16} />Accept</Button>
              <Button size="sm" variant="ghost" aria-label={`Decline ${p.nickname}`} onClick={() => act("PUT", { userId: p.id, accept: false }, "Request declined")}><X size={16} /></Button>
            </Row>))}</ul>
        </Panel>
      )}
      <Panel className="mt-6"><h2 className="font-bold">Your friends</h2>
        {data.friends.length === 0 ? (
          <div className="py-8 text-center"><Users className="mx-auto muted" size={28} /><p className="mt-3 font-semibold">No friends yet</p>
            <p className="muted mt-1 text-sm">After a game, add the person you played with — from the results screen or below.</p></div>
        ) : <ul className="divide-y divide-[var(--line)]">{data.friends.map((p) => (
          <Row key={p.id} p={p}><Button size="sm" variant="ghost" onClick={() => { if (confirm(`Remove ${p.nickname}?`)) act("DELETE", { userId: p.id }, "Removed"); }}>Remove</Button></Row>))}</ul>}
        {data.outgoing.length > 0 && <p className="muted mt-3 text-sm">Waiting on: {data.outgoing.map((p) => p.nickname).join(", ")}</p>}
      </Panel>
      {data.suggestions.length > 0 && (
        <Panel className="mt-6"><h2 className="font-bold">People you've played with</h2>
          <ul className="divide-y divide-[var(--line)]">{data.suggestions.map((p) => (
            <Row key={p.id} p={p}><Button size="sm" variant="secondary" onClick={() => act("POST", { userId: p.id }, `Request sent to ${p.nickname}`)}><UserPlus size={16} />Add</Button></Row>))}</ul>
        </Panel>
      )}
    </>
  );
}
