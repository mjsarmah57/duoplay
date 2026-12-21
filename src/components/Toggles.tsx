"use client";
import { useEffect, useState } from "react";
import { Moon, Sun, Volume2, VolumeX } from "lucide-react";
import { isMuted, setMuted } from "@/lib/client/fx";

export function ThemeToggle() {
  const [dark, setDark] = useState(true);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  const flip = () => {
    const next = !dark; setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("dp-theme", next ? "dark" : "light"); } catch {}
  };
  return (
    <button onClick={flip} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="focus-ring muted grid h-10 w-10 place-items-center rounded-xl hover:text-[var(--text)]">
      {dark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}

export function SoundToggle() {
  const [muted, setM] = useState(false);
  useEffect(() => setM(isMuted()), []);
  return (
    <button onClick={() => { setMuted(!muted); setM(!muted); }} aria-label={muted ? "Unmute sounds" : "Mute sounds"}
      className="focus-ring muted grid h-10 w-10 place-items-center rounded-xl hover:text-[var(--text)]">
      {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
    </button>
  );
}
