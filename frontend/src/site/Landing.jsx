import React, { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Cpu, Layers, Languages, SearchCheck, Users } from "lucide-react";
import { publicApi } from "../api";
import { DepartmentName } from "../citizen/shared";
import { useI18n } from "../i18n";
import AnimatedBackground from "./AnimatedBackground";
import RotatingHeadline from "./RotatingHeadline";

const HOW = [
  { icon: Languages, n: 1 },
  { icon: SearchCheck, n: 2 },
  { icon: CheckCircle2, n: 3 },
];

function NearbyTeaser() {
  const { t } = useI18n();
  const [issues, setIssues] = useState([]);
  useEffect(() => {
    publicApi.getIssues({ limit: 3 }).then(setIssues).catch(() => setIssues([]));
  }, []);
  if (!issues.length) return null;
  return (
    <section className="bg-surface border-y border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-16">
        <div className="flex items-end justify-between gap-4 mb-8">
          <h2 className="text-3xl font-bold tracking-tight">{t("nearby.title")}</h2>
          <a href="#/nearby" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-900 hover:underline">
            {t("near.viewAll")} <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </a>
        </div>
        <ul className="grid md:grid-cols-3 gap-4">
          {issues.map((i) => (
            <li key={i.issue_id} className="rounded-2xl border border-slate-200 bg-canvas p-5 space-y-3" data-testid="teaser-card">
              <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full ${
                i.status === "resolved" ? "bg-brand-100 text-brand-900" : i.status === "in_progress" ? "bg-sky-100 text-sky-900" : "bg-amber-100 text-amber-900"
              }`}>{t(`step.${i.status}`)}</span>
              <p className="font-semibold leading-snug">{i.title}</p>
              <p className="text-sm text-slate-500"><DepartmentName id={i.department_id} fallback={i.department_name} /> · {i.wards.join(", ")}</p>
              <p className="inline-flex items-center gap-1.5 text-sm text-slate-600"><Users className="w-4 h-4" aria-hidden="true" /> {t("nearby.people", { n: i.people_affected })}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default function Landing() {
  const { t } = useI18n();
  const [liveStats, setLiveStats] = useState(null);

  useEffect(() => {
    publicApi.getStats().then(setLiveStats).catch(() => setLiveStats(null));
  }, []);

  const stats = [
    { value: "5", label: t("stats.languages") },
    { value: "6", label: t("stats.departments") },
    { value: "#", label: t("stats.numbered") },
  ];
  return (
    <>
      <section className="relative overflow-hidden min-h-[calc(100vh-9rem)] lg:min-h-[calc(100vh-5rem)] flex items-center" data-testid="landing-hero">
        <AnimatedBackground />
        <div className="relative w-full max-w-5xl mx-auto px-4 sm:px-8 py-16 lg:py-24 flex flex-col items-center">
          <RotatingHeadline textKey="report.title" label={t("report.title")} />
          <p className="mt-8 max-w-2xl text-center text-lg sm:text-xl text-slate-600 leading-relaxed">{t("hero.sub")}</p>
          <div className="mt-9 flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            <a href="#/report" className="min-h-[52px] inline-flex items-center justify-center gap-2 px-8 rounded-2xl bg-brand-600 hover:bg-brand-800 text-white text-lg font-semibold shadow-xl shadow-brand-600/25 transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300">
              {t("hero.ctaReport")} <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </a>
            <a href="#/track" className="min-h-[52px] inline-flex items-center justify-center px-8 rounded-2xl border border-slate-300 bg-surface/70 backdrop-blur hover:bg-slate-100 text-lg font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300">
              {t("hero.ctaTrack")}
            </a>
          </div>

          {/* Param 2 Proof Strip */}
          <div
            data-testid="param2-proof-strip"
            className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-4 rounded-2xl border border-slate-200/90 bg-surface/75 backdrop-blur-md px-5 py-2.5 shadow-sm text-center"
          >
            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800">
              <Cpu className="w-4 h-4 text-brand-600 shrink-0" aria-hidden="true" />
              {t("hero.proofBadge")}
            </span>
            {liveStats && liveStats.total_complaints > 0 && (
              <>
                <span className="hidden sm:inline text-slate-300" aria-hidden="true">|</span>
                <a
                  href="#/officer"
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-brand-900 hover:underline"
                >
                  <Layers className="w-3.5 h-3.5 text-brand-600 shrink-0" aria-hidden="true" />
                  {t("hero.liveStats", {
                    reports: liveStats.total_complaints,
                    issues: liveStats.total_clusters,
                  })}
                </a>
              </>
            )}
          </div>

          <dl className="mt-12 grid grid-cols-3 gap-6 sm:gap-14 w-full max-w-2xl border-t border-slate-200 pt-8">
            {stats.map((s) => (
              <div key={s.label} className="text-center">
                <dt className="sr-only">{s.label}</dt>
                <dd className="text-3xl font-extrabold text-slate-900" aria-hidden="true">{s.value}</dd>
                <p className="mt-1 text-sm text-slate-500">{s.label}</p>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="max-w-6xl mx-auto w-full px-4 sm:px-8 py-16">
        <h2 className="text-3xl font-bold tracking-tight">{t("how.title")}</h2>
        <p className="mt-2 text-slate-500">{t("how.sub")}</p>
        <ol className="mt-8 grid md:grid-cols-3 gap-4">
          {HOW.map(({ icon: Icon, n }) => (
            <li key={n} className="rounded-2xl border border-slate-200 bg-surface p-6 space-y-3 hover:border-brand-300 transition">
              <span className="w-11 h-11 rounded-xl bg-brand-100 text-brand-900 inline-flex items-center justify-center"><Icon className="w-5 h-5" aria-hidden="true" /></span>
              <h3 className="text-lg font-bold">{t(`how.${n}.title`)}</h3>
              <p className="text-slate-600 leading-relaxed">{t(`how.${n}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <NearbyTeaser />
    </>
  );
}
