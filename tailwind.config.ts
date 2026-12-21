import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#101124", 2: "#191B35", 3: "#23264A" },
        brand: { purple: "#8B5CF6", cyan: "#22D3EE", pink: "#EC4899" },
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg, #8B5CF6 0%, #EC4899 50%, #22D3EE 100%)",
      },
    },
  },
  plugins: [],
} satisfies Config;
