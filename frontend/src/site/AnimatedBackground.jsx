import React from "react";

// One glyph per script the product speaks. Pure decoration, so it is hidden from assistive tech.
const GLYPHS = [
  { ch: "अ", left: "8%", top: "18%", delay: "0s", size: "text-6xl" },
  { ch: "த", left: "84%", top: "14%", delay: "1.8s", size: "text-7xl" },
  { ch: "A", left: "14%", top: "62%", delay: "3.6s", size: "text-6xl" },
  { ch: "മ", left: "78%", top: "60%", delay: "5.4s", size: "text-7xl" },
  { ch: "म", left: "46%", top: "84%", delay: "7.2s", size: "text-5xl" },
  { ch: "ब", left: "92%", top: "40%", delay: "2.7s", size: "text-4xl" },
];

/** Drifting turquoise light, a faint grid and floating letters. Motion stops for reduced-motion users. */
export default function AnimatedBackground({ className = "" }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} data-testid="animated-bg">
      <div
        className="absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            "linear-gradient(rgb(var(--c-slate-900) / .05) 1px, transparent 1px), linear-gradient(90deg, rgb(var(--c-slate-900) / .05) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
        }}
      />
      <div className="absolute -top-32 -left-24 w-[34rem] h-[34rem] rounded-full bg-brand-600/25 blur-3xl animate-drift" />
      <div className="absolute top-1/3 -right-32 w-[30rem] h-[30rem] rounded-full bg-brand-500/20 blur-3xl animate-drift [animation-delay:-8s]" />
      <div className="absolute -bottom-40 left-1/3 w-[28rem] h-[28rem] rounded-full bg-brand-800/25 blur-3xl animate-drift [animation-delay:-15s]" />
      {GLYPHS.map((g) => (
        <span
          key={g.ch}
          className={`absolute font-bold text-brand-600 opacity-0 animate-glyph select-none ${g.size}`}
          style={{ left: g.left, top: g.top, animationDelay: g.delay }}
        >
          {g.ch}
        </span>
      ))}
    </div>
  );
}
