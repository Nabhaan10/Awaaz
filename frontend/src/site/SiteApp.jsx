import React, { useState } from "react";
import NearbyTab from "../citizen/NearbyTab";
import ReportTab from "../citizen/ReportTab";
import TrackTab from "../citizen/TrackTab";
import { useI18n } from "../i18n";
import AuthPage from "./AuthPage";
import HistoryPage from "./HistoryPage";
import Landing from "./Landing";
import SiteLayout from "./SiteLayout";

function ReportPage() {
  const { t } = useI18n();
  return (
    <div className="max-w-2xl mx-auto w-full px-4 sm:px-8 py-10 lg:py-16">
      <h1 className="text-4xl font-bold tracking-tight mb-8">{t("report.title")}</h1>
      <div className="rounded-3xl bg-surface border border-slate-200 p-6 sm:p-8 shadow-2xl shadow-brand-600/10">
        <ReportTab
          onTrack={(id) => {
            window.location.hash = `#/track/${id}`;
          }}
        />
      </div>
    </div>
  );
}

/** Every public page of the website, behind one navbar. */
export default function SiteApp({ tab = "home", trackId = "" }) {
  const [id] = useState(trackId);
  let page;
  if (tab === "home") page = <Landing />;
  else if (tab === "report") page = <ReportPage />;
  else if (tab === "track") page = <div className="max-w-2xl mx-auto w-full px-4 sm:px-8 py-10 lg:py-16"><TrackTab initialId={id} /></div>;
  else if (tab === "nearby") page = <div className="max-w-5xl mx-auto w-full px-4 sm:px-8 py-10 lg:py-14"><NearbyTab /></div>;
  else if (tab === "history") page = <HistoryPage />;
  else page = <AuthPage mode={tab === "signup" ? "signup" : "login"} />;
  const navTab = tab === "signup" || tab === "login" || tab === "track" ? "" : tab;
  return <SiteLayout tab={navTab}>{page}</SiteLayout>;
}
