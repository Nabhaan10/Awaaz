import React, { useCallback, useEffect, useState } from "react";
import { Users } from "lucide-react";
import { publicApi, errorKey } from "../api";
import { useI18n } from "../i18n";
import { btnSecondary, DepartmentName, ErrorNote, inputCls } from "./shared";

export default function NearbyTab() {
  const { t } = useI18n();
  const [wards, setWards] = useState([]);
  const [ward, setWard] = useState("");
  const [issues, setIssues] = useState(null);
  const [added, setAdded] = useState({});
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (w) => {
    setError("");
    try {
      setIssues(await publicApi.getIssues({ ward: w, limit: 30 }));
    } catch (err) {
      setIssues([]);
      setError(t(errorKey(err)));
    }
  }, [t]);

  useEffect(() => {
    publicApi.getWards().then(setWards).catch(() => setWards([]));
  }, []);
  useEffect(() => {
    load(ward);
  }, [ward, load]);

  async function affected(issue) {
    setBusyId(issue.issue_id);
    setError("");
    try {
      const res = await publicApi.support(issue.issue_id, { ward });
      setAdded((a) => ({ ...a, [issue.issue_id]: res.people_affected }));
    } catch (err) {
      if (err?.status === 429) setAdded((a) => ({ ...a, [issue.issue_id]: issue.people_affected }));
      else setError(t(errorKey(err)));
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
      <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">{t("nearby.title")}</h2>
      <div className="w-full sm:w-64">
        <label htmlFor="nearby-area" className="block text-base font-semibold text-slate-800 mb-1.5">{t("nearby.area")}</label>
        <select id="nearby-area" value={ward} onChange={(e) => setWard(e.target.value)} className={inputCls}>
          <option value="">{t("nearby.allAreas")}</option>
          {wards.map((w) => <option key={w} value={w}>{w}</option>)}
        </select>
      </div>
      </div>
      <ErrorNote message={error} />
      {issues && issues.length === 0 && !error && <p className="text-base text-slate-600">{t("nearby.empty")}</p>}
      <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {(issues || []).map((issue) => (
          <li key={issue.issue_id} className="rounded-2xl bg-surface border border-slate-200 p-5 space-y-3 flex flex-col justify-between hover:border-brand-300 hover:shadow-lg hover:shadow-brand-600/5 transition" data-testid="issue-card">
            <div className="flex items-start justify-between gap-3">
              <p className="text-base font-semibold text-slate-900">{issue.title}</p>
              <span className={`shrink-0 text-sm font-semibold px-3 py-1 rounded-full ${
                issue.status === "resolved" ? "bg-brand-100 text-brand-900" : issue.status === "in_progress" ? "bg-sky-100 text-sky-900" : "bg-amber-100 text-amber-900"
              }`}>{t(`step.${issue.status}`)}</span>
            </div>
            <p className="text-sm text-slate-600"><DepartmentName id={issue.department_id} fallback={issue.department_name} /> · {issue.wards.join(", ")}</p>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <span className="inline-flex items-center gap-2 text-base text-slate-800">
                <Users className="w-5 h-5" aria-hidden="true" /> {t("nearby.people", { n: added[issue.issue_id] ?? issue.people_affected })}
              </span>
              {issue.status !== "resolved" && (
                <button type="button" className={btnSecondary} disabled={busyId === issue.issue_id || issue.issue_id in added} onClick={() => affected(issue)}>
                  {issue.issue_id in added ? t("nearby.added") : t("nearby.affected")}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
