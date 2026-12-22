import Link from "next/link";
import { Lock, Eye, Timer, RotateCcw } from "lucide-react";
import { GAMES } from "@/lib/game/catalog";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/Toggles";
import { GamePreview } from "@/components/GamePreview";
import { WaxSeal } from "@/components/game/materials";
import { PIECE, discFace, hole, plastic } from "@/components/game/material-styles";

const steps = [
  { t: "Create a private room", d: "Pick a game and best of 1, 3 or 5. You get a six-letter code and a link." },
  { t: "Send the link", d: "WhatsApp it, text it, read the code out on a call. Your partner joins from anywhere." },
  { t: "Lock your secret", d: "The moment you lock, a SHA-256 seal of your answer is sent to your opponent. It can't be changed after that." },
  { t: "Play, then verify", d: "When the round ends, both browsers recompute the seal themselves and show Verified." },
];

/** Hero still life: a Connect Four board mid-game with a sealed envelope leaning on it. */
function TableScene() {
  const R = PIECE.red, Y = PIECE.gold;
  const cells: (string | null)[] = Array(42).fill(null);
  ([[5, 3, R], [5, 2, Y], [5, 4, R], [4, 3, Y], [5, 1, R], [4, 2, R], [3, 3, Y], [4, 4, Y], [5, 5, R], [3, 2, Y], [4, 5, R]] as [number, number, string][])
    .forEach(([r, c, v]) => { cells[r * 7 + c] = v; });
  return (
    <div className="relative mx-auto w-full max-w-[30rem] pb-20 pt-8" aria-hidden>
      <div className="relative mx-auto w-[88%] -rotate-2 pb-5">
        <div className="grid grid-cols-7 gap-1.5 rounded-[18px] p-2.5" style={plastic("#2e56d6")}>
          {cells.map((v, i) => (
            <span key={i} className="relative aspect-square rounded-full" style={hole}>
              {v && <span className="absolute inset-[3%] rounded-full" style={{ background: discFace(v) }} />}
            </span>
          ))}
        </div>
        <span className="absolute bottom-0 left-0 h-6 w-9 rounded-b-lg" style={plastic("#2549bd")} />
        <span className="absolute bottom-0 right-0 h-6 w-9 rounded-b-lg" style={plastic("#2549bd")} />
        {/* a gold disc in hand, about to drop */}
        <span className="absolute -top-12 left-[57%] h-11 w-11 rounded-full sm:h-12 sm:w-12" style={{ background: discFace(Y), boxShadow: "0 10px 14px -4px rgba(0,0,0,.5)" }} />
      </div>
      {/* the sealed envelope */}
      <div className="seal surface absolute bottom-0 -left-1 w-[68%] rotate-[4deg] rounded-xl px-4 py-4 sm:-left-6">
        <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 100"><path d="M0 0 L50 50 L100 0" fill="none" stroke="var(--line)" strokeWidth=".7" vectorEffect="non-scaling-stroke" /></svg>
        <div className="relative flex items-center gap-3">
          <WaxSeal size={52} />
          <div className="min-w-0">
            <p className="display text-base font-semibold leading-tight">Asha sealed her secret</p>
            <p className="hash muted mt-0.5 truncate">3f9a1c07e2b84d6a0e51c9f2d7ab…</p>
          </div>
        </div>
      </div>
    </div>
  );
}

const GROUP_TOKEN: Record<string, string> = { Classic: "#2e56d6", "Board games": "#2f8f5c", "Trust Mode": PIECE.gold, "Couples & friends": PIECE.red };

export default function Landing() {
  return (
    <div className="overflow-x-clip">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
        <Logo />
        <nav className="flex items-center gap-1 text-sm font-medium">
          <a href="#games" className="focus-ring muted hidden rounded-lg px-3 py-2 hover:text-[var(--text)] sm:block">Games</a>
          <a href="#fair-play" className="focus-ring muted hidden rounded-lg px-3 py-2 hover:text-[var(--text)] sm:block">Fair play</a>
          <ThemeToggle />
          <Link href="/signin" className="focus-ring btn-tray ml-1 rounded-xl px-4 py-2 font-semibold">Sign in</Link>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-24">
        <div>
          <h1 className="display-wide text-[3rem] font-semibold leading-[0.95] sm:text-7xl">
            Two players.<br />One connection.<br />Zero cheating.
          </h1>
          <p className="muted mt-6 max-w-[34rem] text-lg leading-relaxed">
            Private mini-games for long-distance couples, faraway friends and family group calls. Every secret answer is sealed the moment it's locked — nobody, not even the person who picked it, can change it.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/dashboard" className="focus-ring btn-toy inline-flex h-14 items-center rounded-2xl px-7 text-lg font-bold">Play now</Link>
            <Link href="/dashboard?create=1" className="focus-ring btn-tray inline-flex h-14 items-center rounded-2xl px-6 text-lg font-bold">Create room</Link>
            <Link href="/join" className="focus-ring btn-tray inline-flex h-14 items-center rounded-2xl px-6 text-lg font-bold">Join with a code</Link>
          </div>
          <p className="muted mt-5 text-sm">Free. No download. Install it as an app from your browser. Guests can play in ten seconds.</p>
        </div>
        <TableScene />
      </section>

      <section id="games" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="display-wide text-4xl font-semibold sm:text-5xl">Eighteen games, one fair engine</h2>
        <p className="muted mt-3 max-w-xl text-lg">Every one runs on the server — turns, timers, answers and scores — so nobody can bend the rules from their browser.</p>
        {(["Classic", "Board games", "Trust Mode", "Couples & friends"] as const).map((group) => (
          <div key={group} className="mt-10">
            <h3 className="display flex items-center gap-2.5 text-2xl font-semibold">
              <span className="h-5 w-5 rounded-full" style={{ background: discFace(GROUP_TOKEN[group]) }} />{group}
            </h3>
            {group === "Trust Mode" && <p className="muted mt-1 max-w-2xl">Both of you lock an answer at the same time. Each answer gets its own seal, and both are revealed together.</p>}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {GAMES.filter((g) => g.group === group).map((g) => (
                <Link key={g.id} href="/dashboard?create=1" className="focus-ring btn-tray group rounded-2xl p-4 sm:p-5 hover:-translate-y-0.5">
                  <span className="well block overflow-hidden rounded-xl"><GamePreview game={g.id} className="block aspect-[16/10] w-full" /></span>
                  <h4 className="display mt-4 flex items-center gap-2 text-2xl font-semibold">
                    <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: discFace(GROUP_TOKEN[group]) }} />{g.name}</h4>
                  <p className="muted mt-1.5">{g.blurb}</p>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="display-wide text-4xl font-semibold sm:text-5xl">How it works</h2>
        <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.t}>
              <span className="display-wide grid h-14 w-14 place-items-center rounded-full text-2xl font-bold" style={{ background: discFace(["#2e56d6", PIECE.red, PIECE.gold, "#2f8f5c"][i]), color: i === 2 ? "#3a2706" : "#fff" }}>{i + 1}</span>
              <h3 className="display mt-4 text-xl font-semibold">{s.t}</h3>
              <p className="muted mt-2 leading-relaxed">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="fair-play" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="seal surface rounded-[2rem] p-7 sm:p-12">
          <WaxSeal size={72} />
          <h2 className="display-wide mt-5 max-w-2xl text-4xl font-semibold sm:text-5xl">Your partner can't change their answer. Neither can you.</h2>
          <div className="mt-10 grid gap-8 md:grid-cols-2">
            {[
              [Lock, "Sealed before you guess", "Locking an answer creates a SHA-256 commitment of the answer plus a random salt. You receive that seal before your first guess."],
              [Eye, "Secrets never reach your browser", "Answers live in a private part of the database. Guesses are checked there. Developer tools and network tabs show nothing useful."],
              [Timer, "The server keeps time and turns", "Out-of-turn moves, replayed requests, late guesses and rapid-fire bots are rejected by the database itself."],
              [RotateCcw, "Refresh-proof", "Close the tab, lose signal, come back — the game is exactly where you left it, and your locked answer still can't move."],
            ].map(([Icon, t, d]) => {
              const I = Icon as typeof Lock;
              return (
                <div key={t as string} className="flex gap-4">
                  <I size={24} className="mt-1 shrink-0 text-[var(--p1)]" />
                  <div><h3 className="display text-lg font-semibold">{t as string}</h3><p className="muted mt-1 leading-relaxed">{d as string}</p></div>
                </div>
              );
            })}
          </div>
          <p className="muted mt-10 max-w-3xl border-t border-[var(--line)] pt-6 text-sm leading-relaxed">
            What a seal proves: the answer revealed at the end is exactly the one locked at the start. What it doesn't prove: that the answer was a good one to pick. That's between you two.
          </p>
        </div>
      </section>

      <footer className="mx-auto mt-10 flex max-w-6xl flex-col gap-6 border-t border-[var(--line)] px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Logo />
        <p className="muted text-sm">Two players. One connection. Zero cheating. © {new Date().getFullYear()} DuoPlay</p>
      </footer>
    </div>
  );
}
