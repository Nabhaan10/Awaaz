import colors from "tailwindcss/colors";
import plugin from "tailwindcss/plugin";

// Theme: turquoise on warm off-white, with a dark (teal-black) mode. Every colour the app uses is a CSS variable,
// so a component written once (`bg-surface text-slate-900`) is correct in both themes.
const hex2rgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

// neutral ramp: light value / dark value per shade (slate is the app's "ink" scale).
// Light = warm off-white paper with deep teal-black ink; dark = teal-black.
const NEUTRAL = {
  50: ["#f4f2ea", "#121e1c"], 100: ["#ece9df", "#182523"], 200: ["#dedacd", "#223330"],
  300: ["#c9c5b6", "#35484a"], 400: ["#9a9c92", "#5f7370"], 500: ["#5f6a67", "#8fa3a0"],
  600: ["#4a5553", "#b5c5c2"], 700: ["#36413f", "#cdd9d6"], 800: ["#1f2c2a", "#e1eae8"],
  900: ["#0b1f1d", "#f4f8f6"], 950: ["#000000", "#000000"],
};
// brand = turquoise. 600/700 stay deep (#0f766e) so white text on buttons has AA contrast; 400/500 are the bright accents.
const BRAND = {
  50: ["#effcf9", "#0c2623"], 100: ["#d3f6ef", "#11403b"], 200: ["#a8ebe1", "#1b6860"],
  300: ["#6edbcd", "#2fa598"], 400: ["#2dd4bf", "#2dd4bf"], 500: ["#14b8a6", "#14b8a6"],
  600: ["#0f766e", "#0f766e"], 700: ["#0f766e", "#0f766e"], 800: ["#115e59", "#115e59"],
  900: ["#134e4a", "#99f6e4"], 950: ["#0b3b37", "#ccfbf1"],
};
// status hues keep their meaning; in dark mode backgrounds sink and text lifts
const STATUS = ["amber", "red", "orange", "rose", "teal", "violet", "sky", "indigo"];
const statusRamp = (hue) => {
  const c = colors[hue];
  const dark = { 50: c[950], 100: c[900], 200: c[800], 300: c[700], 400: c[500], 500: c[400], 600: c[400], 700: c[300], 800: c[200], 900: c[100], 950: c[50] };
  return Object.fromEntries(SHADES.map((s) => [s, [c[s], dark[s]]]));
};

const RAMPS = { slate: NEUTRAL, brand: BRAND, ...Object.fromEntries(STATUS.map((h) => [h, statusRamp(h)])) };
const SURFACE = { canvas: ["#f8f6f0", "#0a1514"], surface: ["#fffdf8", "#101d1b"] };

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
