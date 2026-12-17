import React, { useCallback, useEffect, useState } from "react";
import { Check, Copy, Plus, Search, Users } from "lucide-react";
import { authApi, errorKey } from "../api";
import { useAuth } from "../auth/AuthContext";
import { btnPrimary, DepartmentName, ErrorNote, inputCls, StatusStepper } from "../citizen/shared";
import { useI18n } from "../i18n";

const FILTERS = [["", "history.all"], ["open", "step.open"], ["in_progress", "step.in_progress"], ["resolved", "step.resolved"]];
const LOCALE = { en: "en-IN", hi: "hi-IN", mr: "mr-IN", ta: "ta-IN", ml: "ml-IN" };

function CopyNumber({ id }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={`${t("history.copy")} ${id}`}
      onClick={async () => {
        try { await navigator.clipboard.writeText(id); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked */ }
      }}
      className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 rounded-md px-1"
    >
      {done ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
      {done ? t("history.copied") : ""}
    </button>
  );
}

function DeleteAccount() {
  const { t } = useI18n();
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  async function go(e) {
    e.preventDefault();
    try {
      await authApi.deleteAccount(password);
      await logout();
      window.location.hash = "#/";
    } catch (err) {
      setError(t(errorKey(err)));
    }
  }
  return (
    <div className="mt-16 pt-8 border-t border-slate-200">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="text-sm font-semibold text-slate-500 hover:text-red-700 hover:underline">{t("history.delete")}</button>
      ) : (
        <form onSubmit={go} className="max-w-md space-y-3">
          <p className="text-sm text-slate-600 leading-relaxed">{t("history.deleteWarn")}</p>
          <label htmlFor="del-pw" className="block font-semibold">{t("auth.password")}</label>
          <input id="del-pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} autoComplete="current-password" />
          <ErrorNote message={error} />
          <button type="submit" className="min-h-[44px] px-5 rounded-xl bg-red-700 hover:bg-red-800 text-white font-semibold">{t("history.deleteGo")}</button>
        </form>
      )}
    </div>
  );
}

/** The signed-in citizen's own complaints, newest first, with live progress. */
export default function HistoryPage() {
  const { t, lang } = useI18n();
  const { user, ready } = useAuth();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await authApi.history({ status, q: q.trim() }));
      setError("");
    } catch (err) {
      setError(t(errorKey(err)));
    }
  }, [status, q, t]);

  useEffect(() => {
    if (!user) return undefined;
    const id = setTimeout(load, q ? 300 : 0); // wait for typing to pause
    return () => clearTimeout(id);
  }, [user, load, q]);

  if (!ready) return null;
  if (!user) {
    return (
      <div className="flex-1 flex items-center justify-center px-4 py-20">
        <div className="text-center space-y-5 max-w-sm">
          <p className="text-xl font-semibold">{t("history.loginPrompt")}</p>
          <a href="#/login" className={`${btnPrimary} w-full`}>{t("auth.login")}</a>
          <p><a href="#/signup" className="text-sm font-semibold text-slate-500 hover:text-slate-900 hover:underline">{t("auth.createAccount")}</a></p>
        </div>
      </div>
    );
  }

  const s = data?.summary;
  const tiles = s && [
    [t("history.total"), s.total],
    [t("step.open"), s.open],
    [t("step.in_progress"), s.in_progress],
    [t("step.resolved"), s.resolved],
  ];
  const fmt = (iso) => new Date(iso).toLocaleDateString(LOCALE[lang] || "en-IN", { day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-8 py-10 lg:py-14">
      <h1 className="text-4xl font-bold tracking-tight">{t("history.title")}</h1>
      <p className="mt-2 text-slate-500">{t("history.sub")}</p>

      {tiles && (
        <dl className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-3" data-testid="summary">
          {tiles.map(([label, n]) => (
            <div key={label} className="rounded-2xl border border-slate-200 bg-surface p-4">
              <dd className="text-3xl font-extrabold">{n}</dd>
              <dt className="mt-1 text-sm text-slate-500">{label}</dt>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div role="group" aria-label={t("history.title")} className="flex flex-wrap gap-2">
          {FILTERS.map(([value, key]) => (
            <button key={value || "all"} type="button" onClick={() => setStatus(value)} aria-pressed={status === value}
              className={`min-h-[40px] px-4 rounded-full text-sm font-semibold border transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 ${
                status === value ? "bg-brand-600 text-white border-brand-600" : "bg-surface text-slate-600 border-slate-300 hover:bg-slate-100"}`}>
              {t(key)}
            </button>
          ))}
        </div>
        <div className="relative md:w-72">
          <label htmlFor="hist-q" className="sr-only">{t("history.search")}</label>
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input id="hist-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("history.search")} className={`${inputCls} pl-10 min-h-[44px] py-2`} />
        </div>
      </div>

      <div className="mt-6"><ErrorNote message={error} /></div>

      {data && data.items.length === 0 && !error && (
        <p className="mt-10 text-center text-slate-500" data-testid="history-empty">{t(s.total === 0 ? "history.empty" : "history.noMatch")}</p>
      )}

      <ul className="mt-6 space-y-4">
        {(data?.items || []).map((c) => (
          <li key={c.complaint_id} className="rounded-2xl border border-slate-200 bg-surface p-5 sm:p-6 space-y-5" data-testid="history-item">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <span className="font-mono font-bold tracking-wider">{c.complaint_id}</span>
                <CopyNumber id={c.complaint_id} />
              </div>
              <time dateTime={c.submitted_at} className="text-sm text-slate-500">{fmt(c.submitted_at)}</time>
            </div>
            <p lang={c.detected_language === "code-mixed" ? undefined : c.detected_language} className="text-lg leading-relaxed">{c.text}</p>
            <p className="text-sm text-slate-500"><DepartmentName id={c.department_id} fallback={c.department_name} /> · {c.ward}</p>
            <StatusStepper status={c.status} />
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 text-sm text-slate-700"><Users className="w-4 h-4" aria-hidden="true" /> {t("nearby.people", { n: c.people_affected })}</span>
                {c.joined_existing && <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-brand-100 text-brand-900">{t(c.kind === "support" ? "history.support" : "history.joined")}</span>}
              </div>
              <a href={`#/track/${c.complaint_id}`} className="min-h-[40px] inline-flex items-center px-5 rounded-xl border border-slate-300 text-sm font-semibold hover:bg-slate-100 transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300">{t("history.track")}</a>
            </div>
          </li>
        ))}
      </ul>

      {data && (
        <div className="mt-8 text-center">
          <a href="#/report" className="inline-flex items-center gap-2 min-h-[48px] px-6 rounded-xl border border-dashed border-slate-300 font-semibold text-slate-700 hover:bg-slate-100 transition">
            <Plus className="w-5 h-5" aria-hidden="true" /> {t("history.reportAnother")}
          </a>
        </div>
      )}

      <DeleteAccount />
    </div>
  );
}
