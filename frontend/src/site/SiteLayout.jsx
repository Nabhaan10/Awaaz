import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Globe, History, Home, Landmark, LogOut, MapPin, MessageSquarePlus, ShieldCheck } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { LANGUAGES, useI18n } from "../i18n";
import ThemeToggle from "../theme/ThemeToggle";

const LINKS = [
  { tab: "home", href: "#/", icon: Home, key: "nav.home" },
  { tab: "report", href: "#/report", icon: MessageSquarePlus, key: "nav.report" },
  { tab: "history", href: "#/history", icon: History, key: "nav.history" },
  { tab: "nearby", href: "#/nearby", icon: MapPin, key: "nav.nearby" },
  { tab: "officer", href: "#/officer", icon: ShieldCheck, key: "nav.officer" },
];

const initials = (name) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => Array.from(w)[0].toUpperCase()).join("");

function LanguageDropdown() {
  const { t, lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const current = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        aria-label={t("nav.language")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-full text-sm font-semibold border border-slate-300 bg-surface text-slate-700 hover:bg-slate-100 whitespace-nowrap transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300"
      >
        <Globe className="w-4 h-4 text-brand-600 shrink-0" aria-hidden="true" />
        <span>{current.label}</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t("nav.language")}
          className="absolute right-0 mt-1.5 w-40 rounded-2xl border border-slate-200 bg-surface shadow-xl py-1 z-50"
        >
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              role="menuitemradio"
              aria-checked={lang === l.code}
              lang={l.code}
              onClick={() => {
                setLang(l.code);
                setOpen(false);
              }}
              className={`w-full text-left px-3.5 py-2 text-sm font-medium flex items-center justify-between transition ${
                lang === l.code
                  ? "bg-brand-50 text-brand-900 font-semibold"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <span>{l.label}</span>
              <span className="text-[11px] uppercase text-slate-400 font-mono">{l.code}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AuthArea() {
  const { t } = useI18n();
  const { user, ready, logout } = useAuth();
  if (!ready) return <span className="w-24 h-10 shrink-0" aria-hidden="true" />;
  if (user) {
    return (
      <div className="flex items-center gap-2 shrink-0">
        <a href="#/history" className="flex items-center gap-2 rounded-full pl-1 pr-2.5 py-1 hover:bg-slate-100 transition" aria-label={user.name}>
          <span className="w-9 h-9 rounded-full bg-brand-600 text-white text-sm font-bold inline-flex items-center justify-center" aria-hidden="true">{initials(user.name)}</span>
          <span className="hidden 2xl:block text-sm font-semibold max-w-[8rem] truncate">{user.name}</span>
        </a>
        <button
          type="button"
          onClick={async () => { await logout(); window.location.hash = "#/"; }}
          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-full border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" /> {t("auth.logout")}
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <a href="#/login" className="min-h-[38px] inline-flex items-center px-3.5 rounded-full text-sm font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300">
        {t("auth.login")}
      </a>
      <a href="#/signup" className="min-h-[38px] inline-flex items-center px-3.5 rounded-full text-sm font-semibold bg-brand-600 text-white hover:bg-brand-800 whitespace-nowrap transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300">
        {t("auth.signup")}
      </a>
    </div>
  );
}

/** Sticky single-row navbar + page + footer, shared by every public page of the website. */
export default function SiteLayout({ tab, children }) {
  const { t } = useI18n();
  return (
    <div className="min-h-screen flex flex-col bg-canvas text-slate-900 transition-colors">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-surface/85 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
          <a href="#/" className="flex items-center gap-2 shrink-0" aria-label="Awaaz">
            <span className="w-9 h-9 rounded-xl bg-brand-600 text-white inline-flex items-center justify-center">
              <Landmark className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-lg font-bold tracking-tight">Awaaz</span>
          </a>

          <nav className="hidden lg:flex items-center gap-1 min-w-0" aria-label="Main">
            {LINKS.map(({ tab: id, href, icon: Icon, key }) => (
              <a
                key={id}
                href={href}
                aria-current={tab === id ? "page" : undefined}
                className={`shrink-0 min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-full text-sm font-semibold whitespace-nowrap transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 ${
                  tab === id
                    ? "bg-brand-600 text-white"
                    : id === "officer"
                      ? "text-brand-900 bg-brand-50 hover:bg-brand-100 border border-brand-200"
                      : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-4 h-4 hidden xl:block shrink-0" aria-hidden="true" />
                {t(key)}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageDropdown />
            <ThemeToggle />
            <AuthArea />
          </div>
        </div>

        {/* Compact mobile scroll strip for small screens */}
        <nav className="lg:hidden border-t border-slate-200/70 px-4 py-1.5 flex items-center gap-1 overflow-x-auto" aria-label="Mobile">
          {LINKS.map(({ tab: id, href, key }) => (
            <a
              key={id}
              href={href}
              aria-current={tab === id ? "page" : undefined}
              className={`shrink-0 min-h-[34px] inline-flex items-center px-3 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                tab === id
                  ? "bg-brand-600 text-white"
                  : id === "officer"
                    ? "text-brand-900 bg-brand-50 border border-brand-200"
                    : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {t(key)}
            </a>
          ))}
        </nav>
      </header>

      <main className="flex-1 flex flex-col">{children}</main>

      <footer className="border-t border-slate-200 bg-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
          <p>{t("footer.privacy")}</p>
          <a href="#/officer" className="font-medium hover:text-slate-900 hover:underline">{t("footer.staff")}</a>
        </div>
      </footer>
    </div>
  );
}
