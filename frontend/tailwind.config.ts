import type { Config } from "tailwindcss";

/** Channel-based token -> Tailwind color with alpha support. */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: token("bg"),
        surface: token("surface"),
        raised: token("raised"),
        line: token("line"),
        "line-strong": token("line-strong"),
        fg: token("fg"),
        muted: token("muted"),
        faint: token("faint"),
        accent: token("accent"),
        signal: token("signal"),
        "on-signal": token("on-signal"),
        buy: token("buy"),
        sell: token("sell"),
        hold: token("hold"),
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem", letterSpacing: "0.02em" }], // 11
        xs: ["0.75rem", { lineHeight: "1.1rem" }], // 12
        sm: ["0.8125rem", { lineHeight: "1.25rem" }], // 13
        base: ["0.875rem", { lineHeight: "1.4rem" }], // 14
        md: ["1rem", { lineHeight: "1.55rem" }], // 16
        lg: ["1.25rem", { lineHeight: "1.7rem", letterSpacing: "-0.01em" }], // 20
        xl: ["1.75rem", { lineHeight: "2rem", letterSpacing: "-0.015em" }], // 28
        "2xl": ["2.5rem", { lineHeight: "2.7rem", letterSpacing: "-0.02em" }], // 40
        "3xl": ["3.375rem", { lineHeight: "3.5rem", letterSpacing: "-0.025em" }], // 54
      },
      borderColor: {
        DEFAULT: token("line"),
      },
      // Editorial depth is a hard offset shadow, like a sheet laid on a sheet,
      // never a soft glow. Tuned per surface in components.
      boxShadow: {
        paper: "5px 6px 0 0 rgb(var(--fg) / 0.06)",
        "paper-strong": "6px 7px 0 0 rgb(var(--fg) / 0.1)",
        tooltip: "3px 3px 0 0 rgb(var(--fg) / 0.15)",
      },
      zIndex: {
        grain: "-1",
        base: "0",
        raised: "10",
        sticky: "20",
        overlay: "30",
        tooltip: "40",
      },
      // Print stance: everything is square. No radii anywhere.
      borderRadius: {
        none: "0",
        DEFAULT: "0",
        full: "0",
      },
    },
  },
  plugins: [],
};

export default config;
