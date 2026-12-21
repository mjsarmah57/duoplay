import Link from "next/link";
import { Lock, ShieldCheck, Eye, Timer, RotateCcw, Heart, Handshake } from "lucide-react";
import { GAMES } from "@/lib/game/catalog";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/Toggles";

const steps = [
  { t: "Create a private room", d: "Pick a game and best of 1, 3 or 5. You get a six-letter code and a link." },
  { t: "Send the link", d: "WhatsApp it, text it, read the code out on a call. Your partner joins from anywhere." },
  { t: "Lock your secret", d: "The moment you lock, a SHA-256 seal of your answer is sent to your opponent. It can't be changed after that." },
  { t: "Play, then verify", d: "When the round ends, both browsers recompute the seal themselves and show Verified." },
];

const sample = [
  { q: "We play a best-of-5 every night before bed — 3,000 km apart and it still feels like the same couch.", who: "Ananya & Rohan", where: "Delhi · Toronto" },
  { q: "My brother used to 'change his number'. Not any more.", who: "Kabir", where: "Guwahati" },
  { q: "The colour game is ridiculous and we can't stop.", who: "Maya & Jo", where: "London · Lisbon" },
];

function SealDemo() {
  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className="seal rounded-[2rem] p-6 shadow-2xl shadow-violet-900/30">
        <div className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-2 font-semibold" style={{ color: "var(--p1)" }}><span className="h-2.5 w-2.5 rounded-full bg-current" />Asha locked a number</span>
          <span className="muted">Round 2 of 3</span>
        </div>
        <div className="my-6 flex items-center gap-4">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-[var(--brand)] text-white"><Lock size={30} /></div>
          <div className="min-w-0">
            <p className="display text-2xl font-bold">Sealed at 21:04:17</p>
            <p className="hash muted mt-1">3f9a1c07e2b84d6a0e51c9f2d7ab64e08c13f5a9e7d20b4c61f8a3e95d0c7b12</p>
          </div>
        </div>
        <div className="space-y-2">
          {[["50", "Too high", "var(--p2)"], ["25", "Too low", "var(--p1)"], ["37", "Too high", "var(--p2)"]].map(([g, h, c]) => (
            <div key={g} className="flex items-center justify-between rounded-xl px-4 py-2.5" style={{ background: "var(--surface-2)" }}>
              <span className="display text-xl font-bold">{g}</span><span className="text-sm font-semibold" style={{ color: c }}>{h}</span>
            </div>
          ))}
          <div className="flex items-center justify-between rounded-xl border-2 border-dashed px-4 py-2.5" style={{ borderColor: "var(--p2)" }}>
            <span className="muted">Rahul is guessing…</span><span className="text-sm font-semibold muted">4 attempts left</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="overflow-x-clip">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
        <Logo />
        <nav className="flex items-center gap-1 text-sm font-medium">
          <a href="#games" className="focus-ring muted hidden rounded-lg px-3 py-2 hover:text-[var(--text)] sm:block">Games</a>
          <a href="#fair-play" className="focus-ring muted hidden rounded-lg px-3 py-2 hover:text-[var(--text)] sm:block">Fair play</a>
          <ThemeToggle />
          <Link href="/signin" className="focus-ring ml-1 rounded-xl px-4 py-2 font-semibold surface hover:border-[var(--brand)]">Sign in</Link>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-24">
        <div>
          <h1 className="display-wide text-[2.8rem] font-extrabold leading-[0.95] sm:text-7xl">
            <span style={{ color: "var(--p1)" }}>Two players.</span><br />One connection.<br /><span style={{ color: "var(--p2)" }}>Zero cheating.</span>
          </h1>
          <p className="muted mt-6 max-w-[34rem] text-lg leading-relaxed">
            Private mini-games for long-distance couples, faraway friends and family group calls. Every secret answer is sealed the moment it's locked — nobody, not even the person who picked it, can change it.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/dashboard" className="focus-ring inline-flex h-14 items-center rounded-2xl bg-[var(--brand)] px-7 text-lg font-semibold text-white hover:brightness-110">Play now</Link>
            <Link href="/dashboard?create=1" className="focus-ring surface inline-flex h-14 items-center rounded-2xl px-6 text-lg font-semibold hover:border-[var(--brand)]">Create room</Link>
            <Link href="/join" className="focus-ring surface inline-flex h-14 items-center rounded-2xl px-6 text-lg font-semibold hover:border-[var(--brand)]">Join with a code</Link>
          </div>
          <p className="muted mt-5 text-sm">Free. No download. Install it as an app from your browser. Guests can play in ten seconds.</p>
        </div>
        <SealDemo />
      </section>

      <section id="games" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="display-wide text-4xl font-bold sm:text-5xl">Fourteen games, one fair engine</h2>
        <p className="muted mt-3 max-w-xl text-lg">Every one runs on the server — turns, timers, answers and scores — so nobody can bend the rules from their browser.</p>
        {(["Classic", "Trust Mode", "Couples & friends"] as const).map((group) => (
          <div key={group} className="mt-10">
            <h3 className="flex items-center gap-2 text-xl font-bold">
              {group === "Trust Mode" ? <Handshake size={22} className="text-[var(--brand)]" /> : group === "Couples & friends" ? <Heart size={22} className="text-[var(--p2)]" /> : null}{group}
            </h3>
            {group === "Trust Mode" && <p className="muted mt-1 max-w-2xl">Both of you lock an answer at the same time. Each answer gets its own seal, and both are revealed together.</p>}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {GAMES.filter((g) => g.group === group).map((g) => (
                <Link key={g.id} href="/dashboard?create=1" className={`focus-ring group rounded-3xl p-6 transition hover:-translate-y-0.5 ${g.id === "couple" ? "seal" : "surface hover:border-[var(--brand)]"}`}>
                  <g.icon size={28} className={g.id === "couple" ? "text-[var(--p2)]" : "text-[var(--brand)]"} />
                  <h4 className="display mt-4 text-2xl font-bold">{g.name}</h4>
                  <p className="muted mt-1.5">{g.blurb}</p>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="display-wide text-4xl font-bold sm:text-5xl">How it works</h2>
        <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.t}>
              <span className="display-wide text-5xl font-extrabold text-[var(--brand)]">{i + 1}</span>
              <h3 className="mt-3 text-xl font-bold">{s.t}</h3>
              <p className="muted mt-2 leading-relaxed">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="fair-play" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="seal rounded-[2rem] p-7 sm:p-12">
          <ShieldCheck size={40} className="text-[var(--brand)]" />
          <h2 className="display-wide mt-5 max-w-2xl text-4xl font-bold sm:text-5xl">Your partner can't change their answer. Neither can you.</h2>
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
                  <I size={24} className="mt-1 shrink-0 text-[var(--brand)]" />
                  <div><h3 className="text-lg font-bold">{t as string}</h3><p className="muted mt-1 leading-relaxed">{d as string}</p></div>
                </div>
              );
            })}
          </div>
          <p className="muted mt-10 max-w-3xl border-t border-[var(--line)] pt-6 text-sm leading-relaxed">
            What a seal proves: the answer revealed at the end is exactly the one locked at the start. What it doesn't prove: that the answer was a good one to pick. That's between you two.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="display-wide text-4xl font-bold sm:text-5xl">Played across time zones</h2>
          <span className="rounded-full border border-dashed border-[var(--line)] px-3 py-1 text-xs font-semibold muted">Sample testimonials, placeholder content</span>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {sample.map((s) => (
            <figure key={s.who} className="surface rounded-3xl p-6">
              <blockquote className="text-lg leading-relaxed">“{s.q}”</blockquote>
              <figcaption className="muted mt-5 text-sm"><span className="font-semibold text-[var(--text)]">{s.who}</span><br />{s.where}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <footer className="mx-auto mt-10 flex max-w-6xl flex-col gap-6 border-t border-[var(--line)] px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Logo />
        <p className="muted text-sm">Two players. One connection. Zero cheating. © {new Date().getFullYear()} DuoPlay</p>
      </footer>
    </div>
  );
}
