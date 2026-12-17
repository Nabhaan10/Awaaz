import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, ClipboardCheck, Upload, AlertTriangle, Languages, Loader2 } from "lucide-react";
import { api, LANGUAGE_META } from "../api";

function Heatmap({ title, matrix, rowLabel }) {
  if (!matrix || matrix.rows.length === 0) return null;
  const max = Math.max(1, ...matrix.values.flat());
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
      <h3 className="text-sm font-semibold text-slate-900 mb-3">{title}</h3>
      <div className="overflow-x-auto">
        <table className="text-xs w-full border-separate border-spacing-1">
          <thead>
            <tr>
              <th className="text-left text-slate-500 font-medium">{rowLabel}</th>
              {matrix.columns.map((c) => (
                <th key={c} className="text-slate-500 font-medium px-1 text-center">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((row, r) => (
              <tr key={row}>
                <td className="font-medium text-slate-700 whitespace-nowrap pr-2">{row}</td>
                {matrix.values[r].map((v, c) => (
                  <td
                    key={matrix.columns[c]}
                    title={`${row} × ${matrix.columns[c]}: ${v}`}
                    className="text-center rounded-md font-mono h-8 min-w-[2.5rem]"
                    style={{
                      background: v ? `rgba(79,70,229,${0.12 + 0.78 * (v / max)})` : "#f8fafc",
                      color: v / max > 0.55 ? "#fff" : "#334155",
                    }}
                  >
                    {v || ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ReviewQueue({ queue, departments, onCorrected }) {
  const [busy, setBusy] = useState(null);
  const [last, setLast] = useState(null);

  async function correct(complaintId, departmentId) {
    setBusy(complaintId);
    try {
      setLast(await api.correctDepartment(complaintId, departmentId));
      await onCorrected();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
      <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
        <ClipboardCheck className="w-4 h-4 text-indigo-600" />
        Review Queue
        <span className="text-xs font-mono px-1.5 py-0.5 rounded-full bg-indigo-600 text-white">{queue?.total ?? 0}</span>
      </h3>
      <p className="text-xs text-slate-500">
        Routings below {queue?.threshold ?? 0.28} confidence, or where the top two departments are within {queue?.margin_threshold ?? 0} of each other. Confirm or correct: each decision updates that department&apos;s
        centroid (online mean, zero model calls), so the router learns.
      </p>
      {last && (
        <div className="text-xs rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-2" data-testid="correction-receipt">
          {last.complaint.id}: {last.previous_department_name} → <strong>{last.complaint.department_name}</strong> • centroid
          shift cos={last.centroid_shift.toFixed(4)} • {last.feedback_count} correction(s) learned •{" "}
          {last.would_now_route_correctly ? "now auto-routes correctly" : "needs more examples to flip automatically"}
        </div>
      )}
      {(queue?.items ?? []).length === 0 ? (
        <p className="text-xs text-slate-400 py-4 text-center">Nothing needs review.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {queue.items.map((c) => (
            <li key={c.id} className="py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div className="min-w-0 text-xs">
                <span className="font-mono text-slate-500 mr-2">{c.id}</span>
                <span className="text-slate-800">{c.text}</span>
                <div className="text-slate-500 mt-0.5">
                  Auto: {c.department_name} ({(c.routing_confidence * 100).toFixed(1)}%)
                </div>
              </div>
              <select
                disabled={busy === c.id}
                defaultValue={c.department_id}
                onChange={(e) => correct(c.id, e.target.value)}
                aria-label={`Department for ${c.id}`}
                className="text-xs rounded-lg border border-slate-300 bg-white px-2 py-1.5 shrink-0"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.short_name}</option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BulkImport({ onImported }) {
  const [raw, setRaw] = useState("");
  const [ward, setWard] = useState("Ward 1");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const lines = raw.split("\n").map((l) => l.trim()).filter((l) => l.length >= 4);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.bulkImport({
        items: lines.slice(0, 200).map((text) => ({ text, ward: ward.trim() || "Ward 1" })),
      });
      setResult(res);
      setRaw("");
      await onImported();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
      <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
        <Upload className="w-4 h-4 text-indigo-600" /> Bulk Ticket Import
      </h3>
      <p className="text-xs text-slate-500">
        Paste legacy tickets, one per line (max 200, any language). They are embedded in a <strong>single</strong> Param 2
        call, then routed and deduplicated.
      </p>
      <textarea
        rows={5}
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        aria-label="Tickets, one per line"
        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
      />
      <div className="flex items-center justify-between gap-3">
        <input
          value={ward}
          onChange={(e) => setWard(e.target.value)}
          aria-label="Ward for imported tickets"
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs w-32"
        />
        <button
          type="button"
          disabled={busy || lines.length === 0}
          onClick={run}
          className="text-xs font-semibold px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white inline-flex items-center gap-1.5"
        >
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Import {lines.length} ticket{lines.length === 1 ? "" : "s"}
        </button>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      {result && (
        <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2" data-testid="bulk-result">
          Imported {result.imported}: {result.merged} merged into existing issues, {result.new_clusters} new, {result.needs_review} need
          review • {result.embed_calls} Param 2 call.
        </p>
      )}
    </div>
  );
}

export default function Insights({ departments, onDataChanged }) {
  const [insights, setInsights] = useState(null);
  const [queue, setQueue] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const [i, q] = await Promise.all([api.getInsights(), api.getReviewQueue()]);
      setInsights(i);
      setQueue(q);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function refreshAll() {
    await load();
    if (onDataChanged) await onDataChanged();
  }

  if (error) return <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</div>;
  if (!insights) return <div className="bg-white rounded-2xl border p-10 text-center text-sm text-slate-500">Loading insights…</div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500">Duplicate work orders avoided</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{insights.duplicates_avoided}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500">Officer corrections learned</div>
          <div className="text-2xl font-bold text-indigo-700 mt-1">{insights.officer_corrections}</div>
        </div>
        <a
          href={api.exportClustersUrl()}
          className="bg-slate-900 hover:bg-slate-800 text-white rounded-2xl p-4 shadow-sm text-sm font-semibold flex items-center justify-center"
        >
          ⬇ Export work orders (CSV)
        </a>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Heatmap title="Ward × Department hotspots" matrix={insights.ward_department} rowLabel="Ward" />
        <Heatmap title="Language × Department coverage" matrix={insights.language_department} rowLabel="Lang" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-600" /> Top wards
          </h3>
          <ul className="space-y-1.5 text-xs">
            {insights.hotspots.map((h) => (
              <li key={h.ward} className="flex justify-between gap-2">
                <span className="font-medium text-slate-800">{h.ward}</span>
                <span className="text-slate-600">
                  {h.complaints} reports • mostly {h.top_department} ({Math.round(h.top_department_share * 100)}%)
                </span>
              </li>
            ))}
          </ul>
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 pt-2">
            <Languages className="w-4 h-4 text-indigo-600" /> Cross-lingual proof points
          </h3>
          <ul className="space-y-1.5 text-xs">
            {insights.cross_lingual_highlights.map((c) => (
              <li key={c.cluster_id} className="flex items-center justify-between gap-2">
                <span className="truncate text-slate-700">{c.canonical_title}</span>
                <span className="shrink-0 flex gap-1">
                  {c.languages_present.map((l) => (
                    <span key={l} className={`px-1.5 py-0.5 rounded border font-semibold ${LANGUAGE_META[l]?.badgeClass || "bg-slate-100"}`}>
                      {LANGUAGE_META[l]?.label || l.toUpperCase()}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          {insights.cohesion_alerts.length > 0 && (
            <>
              <h3 className="text-sm font-semibold text-amber-800 flex items-center gap-2 pt-2">
                <AlertTriangle className="w-4 h-4" /> Cohesion alerts (possible wrong merge)
              </h3>
              <ul className="space-y-1.5 text-xs">
                {insights.cohesion_alerts.map((a) => (
                  <li key={a.cluster_id} className="text-slate-700">
                    <span className="font-mono">{a.cluster_id}</span>: “{a.weakest_text}” sits at {a.weakest_similarity.toFixed(3)} from its cluster centre
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <ReviewQueue queue={queue} departments={departments} onCorrected={refreshAll} />
      </div>

      <BulkImport onImported={refreshAll} />
    </div>
  );
}
