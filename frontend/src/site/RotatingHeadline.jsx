import React, { useEffect, useState } from "react";
import { LANGUAGES, TRANSLATIONS, useI18n } from "../i18n";

/**
 * The same sentence, one language at a time: it blurs in, holds, then the next script takes over.
 * Sighted visitors see every language in turn; assistive tech reads one stable heading in the chosen
 * language (`label`). Cycling stops when the visitor prefers reduced motion; the dots still let
 * anyone pick a language by hand.
 */
export default function RotatingHeadline({ textKey, label, align = "center", intervalMs = 2800, sizeClass = "text-5xl sm:text-6xl xl:text-7xl" }) {
  const { t } = useI18n();
  const [active, setActive] = useState(0);

  useEffect(() => {
    const mq = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    if (mq?.matches) return undefined;
    const id = setInterval(() => setActive((a) => (a + 1) % LANGUAGES.length), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, active]); // restarting on `active` gives a manual pick a full interval of attention

  const lang = LANGUAGES[active];
  const center = align === "center";
  return (
    <div className={center ? "text-center" : "text-left"} data-testid="rotating-headline">
      <h1 className="sr-only">{label}</h1>
      <div className={`flex items-center ${center ? "justify-center" : "justify-start"} min-h-[8.5rem] sm:min-h-[10rem] xl:min-h-[12rem]`}>
        <p
          key={lang.code}
          lang={lang.code}
          aria-hidden="true"
          className={`${sizeClass} font-extrabold tracking-tight leading-[1.15] text-slate-900 animate-lang-in text-balance`}
          data-testid="headline-text"
        >
          {TRANSLATIONS[lang.code][textKey]}
        </p>
      </div>
      <div className={`mt-5 flex items-center gap-3 ${center ? "justify-center" : "justify-start"}`}>
        <div className="flex items-center gap-2" role="group" aria-label={t("nav.language")}>
          {LANGUAGES.map((l, i) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setActive(i)}
              aria-label={l.label}
              aria-pressed={i === active}
              className="p-1.5 rounded-full focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300"
            >
              <span className={`block h-2 rounded-full transition-all duration-500 ${i === active ? "w-8 bg-brand-600" : "w-2 bg-slate-300"}`} />
            </button>
          ))}
        </div>
        <span className="text-sm font-semibold text-slate-500" lang={lang.code} aria-hidden="true">{lang.label}</span>
      </div>
    </div>
  );
}
