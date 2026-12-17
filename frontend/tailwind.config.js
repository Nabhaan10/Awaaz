import colors from "tailwindcss/colors";
import plugin from "tailwindcss/plugin";

// Theme: black / white / purple, with a dark mode. Every colour the app uses is a CSS variable,
// so a component written once (`bg-surface text-slate-900`) is correct in both themes.
const hex2rgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

// neutral ramp: light value / dark value per shade (slate is the app's "ink" scale)
const NEUTRAL = {
  50: ["#fafafa", "#141417"], 100: ["#f4f4f5", "#1c1c21"], 200: ["#e4e4e7", "#2a2a30"],
  300: ["#d4d4d8", "#3f3f46"], 400: ["#a1a1aa", "#71717a"], 500: ["#71717a", "#a1a1aa"],
  600: ["#52525b", "#c4c4cc"], 700: ["#3f3f46", "#d4d4d8"], 800: ["#27272a", "#e4e4e7"],
  900: ["#09090b", "#fafafa"], 950: ["#000000", "#000000"],
};
const BRAND = {
  50: ["#f5f3ff", "#1d1535"], 100: ["#ede9fe", "#2b1d52"], 200: ["#ddd6fe", "#4c3a85"],
  300: ["#c4b5fd", "#8b6fe0"], 400: ["#a78bfa", "#a78bfa"], 500: ["#8b5cf6", "#8b5cf6"],
  600: ["#7c3aed", "#7c3aed"], 700: ["#7c3aed", "#7c3aed"], 800: ["#6d28d9", "#6d28d9"],
  900: ["#4c1d95", "#ddd6fe"], 950: ["#2e1065", "#ede9fe"],
};
// status hues keep their meaning; in dark mode backgrounds sink and text lifts
const STATUS = ["amber", "red", "orange", "rose", "teal", "violet", "sky", "indigo"];
const statusRamp = (hue) => {
  const c = colors[hue];
  const dark = { 50: c[950], 100: c[900], 200: c[800], 300: c[700], 400: c[500], 500: c[400], 600: c[400], 700: c[300], 800: c[200], 900: c[100], 950: c[50] };
  return Object.fromEntries(SHADES.map((s) => [s, [c[s], dark[s]]]));
};

const RAMPS = { slate: NEUTRAL, brand: BRAND, ...Object.fromEntries(STATUS.map((h) => [h, statusRamp(h)])) };
const SURFACE = { canvas: ["#fafafa", "#09090b"], surface: ["#ffffff", "#141417"] };

const varsFor = (idx) => {
  const out = {};
  for (const [name, ramp] of Object.entries(RAMPS)) for (const s of SHADES) out[`--c-${name}-${s}`] = hex2rgb(ramp[s][idx]);
  for (const [name, pair] of Object.entries(SURFACE)) out[`--c-${name}`] = hex2rgb(pair[idx]);
  return out;
};
const ref = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        canvas: ref("canvas"),
        surface: ref("surface"),
        ...Object.fromEntries(Object.keys(RAMPS).map((n) => [n, Object.fromEntries(SHADES.map((s) => [s, ref(`${n}-${s}`)]))])),
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      keyframes: {
        "lang-in": { "0%": { opacity: "0", transform: "translateY(14px)", filter: "blur(6px)" }, "100%": { opacity: "1", transform: "none", filter: "none" } },
        "fade-up": { "0%": { opacity: "0", transform: "translateY(8px)" }, "100%": { opacity: "1", transform: "none" } },
        drift: {
          "0%, 100%": { transform: "translate3d(0,0,0) scale(1)" },
          "33%": { transform: "translate3d(7%,-9%,0) scale(1.12)" },
          "66%": { transform: "translate3d(-6%,6%,0) scale(.95)" },
        },
        glyph: {
          "0%": { opacity: "0", transform: "translateY(18px) rotate(-5deg)" },
          "45%": { opacity: ".5" },
          "100%": { opacity: "0", transform: "translateY(-34px) rotate(5deg)" },
        },
      },
      animation: {
        "lang-in": "lang-in .7s cubic-bezier(.2,.7,.2,1) both",
        "fade-up": ".5s ease-out both",
        drift: "drift 22s ease-in-out infinite",
        glyph: "glyph 9s ease-in-out infinite",
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({ ":root": varsFor(0), ".dark": { ...varsFor(1), colorScheme: "dark" } });
    }),
  ],
};
