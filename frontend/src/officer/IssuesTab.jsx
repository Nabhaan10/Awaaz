import React, { useState } from "react";
import { ChevronDown, ChevronUp, Download, Users } from "lucide-react";
import { api, LANGUAGE_META, PRIORITY_STYLE } from "../api";

const STATUS_LABEL = { open: "New", in_progress: "In progress", resolved: "Fixed" };
const PRIORITY_LABEL = { Critical: "Urgent", High: "High", Medium: "Medium", Low: "Low" };

export default function IssuesTab({ clusters, departments, onDataChanged }) {
  const [dept, setDept] = useState("");
  const [priority, setPriority] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState("");
  const [related, setRelated] = useState({});
  const [error, setError] = useState("");

  const shown = clusters.filter(
    (c) => (!dept || c.department_id === dept) && (!priority || c.priority === priority) && (!status || c.status === status)
  );

  async function changeStatus(id, next) {
    setBusy(id);
    setError("");
    try {
      await api.updateClusterStatus(id, next);
      await onDataChanged();
    } catch {
      setError("Could not update. Please try again.");
    } finally {
      setBusy("");
    }
  }

  async function changeDepartment(complaintId, departmentId) {
    setBusy(complaintId);
    setError("");
    try {
      await api.correctDepartment(complaintId, departmentId);
      await onDataChanged();
    } catch {
      setError("Could not update. Please try again.");
    } finally {
      setBusy("");
    }
  }

  async function showSimilar(id) {
    setRelated((r) => ({ ...r, [id]: { loading: true, items: [] } }));
    try {
      const res = await api.getRelatedClusters(id, 4);
      setRelated((r) => ({ ...r, [id]: { loading: false, items: res.related } }));
    } catch {
      setRelated((r) => ({ ...r, [id]: { loading: false, items: [] } }));
    }
  }

  async function download() {
    try {
      const blob = await api.exportClustersCsv({ department_id: dept, priority, status });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "awaaz-work-orders.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Could not download. Please try again.");
    }
  }

  const sel = "text-sm rounded-lg border border-slate-300 bg-surface px-3 py-2";
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-900">Issues to act on</h2>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)} className={sel}>
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.short_name}</option>)}
          </select>
          <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} className={sel}>
            <option value="">All priorities</option>
            {Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={sel}>
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button type="button" onClick={download} className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg bg-zinc-900 text-white hover:bg-slate-800">
            <Download className="w-4 h-4" aria-hidden="true" /> Download list (CSV)
          </button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {shown.length === 0 && <p className="text-slate-500 py-8 text-center">No issues match.</p>}

      {shown.map((c) => {
        const isOpen = open === c.cluster_id;
        const rel = related[c.cluster_id];
        return (
          <article key={c.cluster_id} className="rounded-xl border border-slate-200 bg-surface" data-testid="issue">
            <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`px-2.5 py-0.5 rounded-full border font-semibold ${PRIORITY_STYLE[c.priority]}`}>{PRIORITY_LABEL[c.priority]}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 font-medium">{c.department_name}</span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-zinc-900 text-white font-semibold">
                    <Users className="w-3 h-3" aria-hidden="true" /> {c.citizens_affected} people
                  </span>
                  <span className="text-slate-500 font-mono">{c.cluster_id}</span>
                </div>
                <p className="text-base font-medium text-slate-900">{c.canonical_title}</p>
                <p className="text-xs text-slate-500">
                  Areas: {c.wards_affected.join(", ")} · Languages:{" "}
                  {c.languages_present.map((l) => LANGUAGE_META[l]?.name || l).join(", ")}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label={`Status of ${c.cluster_id}`}
                  value={c.status}
                  disabled={busy === c.cluster_id}
                  onChange={(e) => changeStatus(c.cluster_id, e.target.value)}
                  className={sel}
                >
                  {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <button type="button" onClick={() => setOpen(isOpen ? null : c.cluster_id)} className="inline-flex items-center gap-1 text-sm font-medium px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50">
                  {isOpen ? <>Hide <ChevronUp className="w-4 h-4" aria-hidden="true" /></> : <>{c.complaints.length} reports <ChevronDown className="w-4 h-4" aria-hidden="true" /></>}
                </button>
              </div>
            </div>
            {isOpen && (
              <div className="border-t border-slate-200 px-4 py-3 space-y-3">
                {c.complaints.map((item) => {
                  const langMeta = LANGUAGE_META[item.detected_language] || {
                    label: (item.detected_language || "en").toUpperCase(),
                    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
                  };
                  const matchPct = Math.round((item.duplicate_similarity ?? 1) * 100);
                  return (
                    <div key={item.id} className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-sm py-1.5 border-b last:border-b-0 border-slate-100">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${langMeta.badgeClass}`}>
                            {langMeta.label}
                          </span>
                          <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-900 border border-brand-200">
                            {matchPct}% match
                          </span>
                        </div>
                        <p className="text-slate-900">{item.text}</p>
                        <p className="text-xs text-slate-500">{item.citizen_name} · {item.ward} · <span className="font-mono">{item.id}</span></p>
                      </div>
                      <label className="text-xs text-slate-600 shrink-0">
                        Department
                        <select
                          value={item.department_id}
                          disabled={busy === item.id}
                          onChange={(e) => changeDepartment(item.id, e.target.value)}
                          aria-label={`Department for ${item.id}`}
                          className="ml-2 text-xs rounded border border-slate-300 bg-surface px-2 py-1"
                        >
                          {departments.map((d) => <option key={d.id} value={d.id}>{d.short_name}</option>)}
                        </select>
                      </label>
                    </div>
                  );
                })}
                {!rel ? (
                  <button type="button" onClick={() => showSimilar(c.cluster_id)} className="text-sm font-medium text-brand-900 hover:underline">
                    Show similar issues
                  </button>
                ) : rel.loading ? (
                  <p className="text-sm text-slate-500">Looking…</p>
                ) : (
                  <ul className="text-sm space-y-1" data-testid="similar-list">
                    {rel.items.map((r) => <li key={r.cluster_id} className="text-slate-700"><span className="font-mono text-slate-400 mr-2">{r.cluster_id}</span>{r.canonical_title}</li>)}
                  </ul>
                )}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
