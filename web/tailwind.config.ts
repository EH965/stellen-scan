import type { Config } from "tailwindcss";

// Farben, Radien und Größen aus dem Stellen-Scan Design System (design-system/project/tokens.json).
// Die Werte selbst stehen als CSS-Variablen in src/app/globals.css.
const v = (name: string) => `var(--${name})`;

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: { DEFAULT: v("surface"), muted: v("surface-muted"), raised: v("surface-raised"), inverse: v("surface-inverse") },
        ink: { DEFAULT: v("ink"), muted: v("ink-muted"), subtle: v("ink-subtle"), inverse: v("ink-inverse"), "inverse-muted": v("ink-inverse-muted") },
        silver: { DEFAULT: v("silver"), soft: v("silver-soft") },
        line: { DEFAULT: v("line"), control: v("line-control") },
        primary: { DEFAULT: v("primary"), hover: v("primary-hover"), on: v("on-primary") },
        positive: { DEFAULT: v("positive"), soft: v("positive-soft") },
        warning: { DEFAULT: v("warning"), soft: v("warning-soft") },
        danger: { DEFAULT: v("danger"), soft: v("danger-soft") },
        accent: { DEFAULT: v("accent"), soft: v("accent-soft") },
      },
      borderRadius: { md: "6px", lg: "8px" },
      boxShadow: { menu: v("shadow-menu") },
      maxWidth: { container: "1440px" },
      height: { header: "72px" },
      fontFamily: { sans: ["var(--font-inter)", "Inter", "Roboto", "system-ui", "sans-serif"] },
      outlineColor: { focus: v("focus-ring") },
    },
  },
  plugins: [],
};
export default config;
