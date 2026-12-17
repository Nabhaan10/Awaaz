import React from "react";
import { History, Home, Landmark, LogOut, MapPin, MessageSquarePlus } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { LANGUAGES, useI18n } from "../i18n";
import ThemeToggle from "../theme/ThemeToggle";

const LINKS = [
  { tab: "home", href: "#/", icon: Home, key: "nav.home" },
  { tab: "report", href: "#/report", icon: MessageSquarePlus, key: "nav.report" },
  { tab: "history", href: "#/history", icon: History, key: "nav.history" },
  { tab: "nearby", href: "#/nearby", icon: MapPin, key: "nav.nearby" },
];

const initials = (name) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => Array.from(w)[0].toUpperCase()).join("");

function AuthArea() {
  const { t } = useI18n();
  const { user, ready, logout } = useAuth();
  if (!ready) return <span className="w-24 h-10" aria-hidden="true" />;
  if (user) {
    return (
      <div className="flex items-center gap-2">
        <a href="#/history" className="flex items-center gap-2 rounded-full pl-1 pr-3 py-1 hover:bg-slate-100 transition" aria-label={user.name}>
          <span className="w-9 h-9 rounded-full bg-brand-600 text-white text-sm font-bold inline-flex items-center justify-center" aria-hidden="true">{initials(user.name)}</span>
          <span className="hidden xl:block text-sm font-semibold max-w-[8rem] truncate">{user.name}</span>
        </a>
        <button
          type="button"
          onClick={async () => { await logout(); window.location.hash = "#/"; }}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-full border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" /> {t("auth.logout")}
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <a href="#/login" className="min-h-[40px] inline-flex items-center px-4 rounded-full text-sm font-semibold text-slate-700 hover:bg-slate-100 transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300">
        {t("auth.login")}
      </a>
      <a href="#/signup" className="min-h-[40px] inline-flex items-center px-4 rounded-full text-sm font-semibold bg-brand-600 text-white hover:bg-brand-800 transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300">
        {t("auth.signup")}
      </a>
    </div>
  );
}

/** Sticky navbar + page + footer, shared by every public page of the website. */
export default function SiteLayout({ tab, children }) {
  const { t, lang, setLang } = useI18n();
  return (
    <div className="min-h-screen flex flex-col bg-canvas text-slate-900 transition-colors">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-surface/85 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <a href="#/" className="flex items-center gap-2.5 mr-auto lg:mr-0" aria-label="PolyDesk">
            <span className="w-10 h-10 rounded-xl bg-brand-600 text-white inline-flex items-center justify-center">
              <Landmark className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-xl font-bold tracking-tight">PolyDesk</span>
          </a>

          <nav className="order-last lg:order-none w-full lg:w-auto lg:flex-1 flex gap-1 overflow-x-auto lg:overflow-visible" aria-label="Main">
            {LINKS.map(({ tab: id, href, icon: Icon, key }) => (
              <a
                key={id}
                href={href}
                aria-current={tab === id ? "page" : undefined}
                className={`flex-1 lg:flex-none shrink-0 min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 rounded-full text-sm font-semibold whitespace-nowrap transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 ${
                  tab === id ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-4 h-4 hidden 2xl:block" aria-hidden="true" />
                {t(key)}
              </a>
            ))}
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label={t("nav.language")} className="flex gap-1">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  lang={l.code}
                  onClick={() => setLang(l.code)}
                  aria-pressed={lang === l.code}
                  className={`min-h-[36px] px-2.5 rounded-full text-sm font-semibold border transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 ${
                    lang === l.code ? "bg-slate-900 text-surface border-slate-900" : "bg-surface text-slate-600 border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <ThemeToggle />
            <AuthArea />
          </div>
        </div>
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
