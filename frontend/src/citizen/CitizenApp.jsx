import React, { useState } from "react";
import { Landmark, MessageSquarePlus, ClipboardList, MapPin } from "lucide-react";
import { LANGUAGES, useI18n } from "../i18n";
import ReportTab from "./ReportTab";
import TrackTab from "./TrackTab";
import NearbyTab from "./NearbyTab";

const TABS = [
  { id: "report", icon: MessageSquarePlus, key: "nav.report" },
  { id: "track", icon: ClipboardList, key: "nav.track" },
  { id: "nearby", icon: MapPin, key: "nav.nearby" },
];

export default function CitizenApp({ initialTab = "report", initialTrackId = "" }) {
  const { t, lang, setLang } = useI18n();
  const [tab, setTab] = useState(initialTab);
  const [trackId, setTrackId] = useState(initialTrackId);

  return (
    <div className="min-h-screen bg-stone-50 text-slate-900">
      <header className="bg-emerald-800 text-white">
        <div className="max-w-2xl mx-auto px-4 py-4 space-y-3">
          <div className="flex items-center gap-3">
            <Landmark className="w-8 h-8" aria-hidden="true" />
            <div>
              <h1 className="text-2xl font-bold leading-tight">PolyDesk</h1>
              <p className="text-base text-emerald-50">{t("tagline")}</p>
            </div>
          </div>
          <div role="group" aria-label={t("nav.language")} className="flex flex-wrap gap-2">
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                lang={l.code}
                onClick={() => setLang(l.code)}
                aria-pressed={lang === l.code}
                className={`min-h-[44px] px-4 rounded-full text-base font-semibold border-2 transition focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300 ${
                  lang === l.code ? "bg-white text-emerald-900 border-white" : "bg-emerald-700 text-white border-emerald-500 hover:bg-emerald-600"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <nav className="bg-white border-b border-slate-200 sticky top-0 z-10" aria-label="Main">
        <div className="max-w-2xl mx-auto grid grid-cols-3">
          {TABS.map(({ id, icon: Icon, key }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={`min-h-[64px] flex flex-col items-center justify-center gap-1 px-1 text-sm sm:text-base font-semibold border-b-4 transition focus:outline-none focus-visible:bg-emerald-50 ${
                tab === id ? "border-emerald-700 text-emerald-900" : "border-transparent text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon className="w-6 h-6" aria-hidden="true" />
              <span className="text-center leading-tight">{t(key)}</span>
            </button>
          ))}
        </div>
      </nav>

      <main className="max-w-2xl mx-auto px-4 py-6">
        {tab === "report" && (
          <ReportTab
            onTrack={(id) => {
              setTrackId(id);
              setTab("track");
            }}
          />
        )}
        {tab === "track" && <TrackTab initialId={trackId} />}
        {tab === "nearby" && <NearbyTab />}
      </main>

      <footer className="max-w-2xl mx-auto px-4 pb-8 text-center">
        <a href="#/officer" className="text-sm text-slate-500 hover:underline">{t("footer.staff")}</a>
      </footer>
    </div>
  );
}
