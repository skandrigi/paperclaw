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
        xl: ["1.75rem", { lineHeight: "2rem", letterSpacing: "-0.02em" }], // 28
        "2xl": ["2.5rem", { lineHeight: "2.6rem", letterSpacing: "-0.025em" }], // 40
      },
      borderColor: {
        DEFAULT: token("line"),
      },
      // Sharp stance: structure is square; 2px only on the smallest controls.
      borderRadius: {
        DEFAULT: "2px",
      },
    },
  },
  plugins: [],
};

export default config;
