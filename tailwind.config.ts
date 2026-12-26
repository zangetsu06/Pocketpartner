import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "media",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "var(--bg-canvas)",
        surface: "var(--bg-surface)",
        "surface-subtle": "var(--bg-surface-subtle)",
        hairline: "var(--border-hairline)",
        ink: "var(--text-primary)",
        muted: "var(--text-secondary)",
        terracotta: "var(--accent-terracotta)",
        "terracotta-soft": "var(--accent-terracotta-soft)",
        sage: "var(--accent-sage)",
        "sage-soft": "var(--accent-sage-soft)",
        navy: "var(--accent-navy)",
        amber: "var(--accent-amber)",
        "amber-soft": "var(--accent-amber-soft)",
      },
      fontFamily: {
        serif: ["var(--font-newsreader)", "Georgia", "serif"],
        sans: ["var(--font-inter)", "system-ui", "-apple-system", "sans-serif"],
      },
      borderRadius: {
        "2xl": "1rem",
      },
    },
  },
  plugins: [],
};

export default config;
