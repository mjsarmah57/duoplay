"use client";
/** Tiny synthesized sound effects (no audio files) + haptics, with a mute toggle. */
let ctx: AudioContext | null = null;
export const isMuted = () => { try { return localStorage.getItem("dp-muted") === "1"; } catch { return false; } };
export const setMuted = (m: boolean) => { try { localStorage.setItem("dp-muted", m ? "1" : "0"); } catch {} };

type Fx = "lock" | "tick" | "high" | "low" | "win" | "lose" | "join" | "tap";
const notes: Record<Fx, [number, number][]> = {
  tap: [[660, 0.04]], tick: [[880, 0.05]], join: [[523, 0.08], [784, 0.1]],
  lock: [[220, 0.06], [330, 0.06], [440, 0.12]], high: [[392, 0.1], [262, 0.12]], low: [[262, 0.1], [392, 0.12]],
  win: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.25]], lose: [[392, 0.15], [311, 0.25]],
};
export function play(fx: Fx) {
  vibrate(fx === "lock" ? [20, 40, 30] : fx === "win" ? [30, 50, 30, 50, 60] : 12);
  if (isMuted() || typeof window === "undefined") return;
  try {
    ctx ??= new AudioContext();
    let t = ctx.currentTime;
    for (const [f, d] of notes[fx]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "triangle"; o.frequency.value = f;
      g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + d); t += d * 0.9;
    }
  } catch {}
}
export function vibrate(p: number | number[]) { try { navigator.vibrate?.(p); } catch {} }
