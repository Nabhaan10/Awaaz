import React, { useState } from "react";
import { Users, ChevronDown, ChevronUp, Layers, Filter, SlidersHorizontal } from "lucide-react";
import { api, LANGUAGE_META, PRIORITY_STYLE } from "../api";

export default function ClusterBoard({
  clusters,
  departments,
  dedupThreshold,
  matchScope,
  onThresholdApply,
  onStatusChange,
  onDataChanged,
  defaultThreshold = 0.78,
}) {
  const [selectedDept, setSelectedDept] = useState("");
  const [selectedPriority, setSelectedPriority] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [related, setRelated] = useState({});
  const [correctingId, setCorrectingId] = useState(null);

  const [draftThreshold, setDraftThreshold] = useState(dedupThreshold);
  const [draftScope, setDraftScope] = useState(matchScope);
  const [reclustering, setReclustering] = useState(false);

  const filtered = clusters.filter((c) => {
    if (selectedDept && c.department_id !== selectedDept) return false;
    if (selectedPriority && c.priority !== selectedPriority) return false;
    return true;
  });

  async function handleStatusChange(clusterId, nextStatus) {
    setUpdatingId(clusterId);
    try {
      await onStatusChange(clusterId, nextStatus);
    } finally {
      setUpdatingId(null);
    }
  }

  async function loadRelated(clusterId) {
    setRelated((r) => ({ ...r, [clusterId]: { loading: true, items: [] } }));
    try {
      const res = await api.getRelatedClusters(clusterId, 4);
      setRelated((r) => ({ ...r, [clusterId]: { loading: false, items: res.related } }));
    } catch (err) {
      setRelated((r) => ({ ...r, [clusterId]: { loading: false, items: [], error: err.message } }));
    }
  }

  async function handleCorrect(complaintId, departmentId) {
    setCorrectingId(complaintId);
    try {
      await api.correctDepartment(complaintId, departmentId);
      if (onDataChanged) await onDataChanged();
    } finally {
      setCorrectingId(null);
    }
  }

  async function handleApplyThreshold(nextThresh = draftThreshold, nextScope = draftScope) {
    setReclustering(true);
    try {
      await onThresholdApply(nextThresh, nextScope);
    } finally {
      setReclustering(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-600" />
            Deduplicated Issue Clusters
          </h2>
          <p className="text-sm text-slate-500">
            Cross-lingual reports grouped via cosine similarity • Priority tiers: 1–2 Low, 3–4 Medium, 5–7 High, 8+ Critical.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="w-3.5 h-3.5" />
          </div>
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="text-xs rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.short_name}
              </option>
            ))}
          </select>

          <select
            value={selectedPriority}
            onChange={(e) => setSelectedPriority(e.target.value)}
            className="text-xs rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="">All Priorities</option>
            <option value="Critical">Critical (8+)</option>
            <option value="High">High (5–7)</option>
            <option value="Medium">Medium (3–4)</option>
            <option value="Low">Low (1–2)</option>
          </select>

          <a
            href={api.exportClustersUrl({ department_id: selectedDept, priority: selectedPriority })}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white"
          >
            ⬇ CSV
          </a>
        </div>
      </div>

      {/* DEDUP_THRESHOLD Interactive Slider Control (per AGENTS.md) */}
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex-1 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-indigo-950">
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
              DEDUP_THRESHOLD Cosine Slider
            </span>
            <span className="font-mono text-sm text-indigo-700">{draftThreshold.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min="0.50"
            max="0.95"
            step="0.01"
            value={draftThreshold}
            onChange={(e) => setDraftThreshold(parseFloat(e.target.value))}
            className="w-full accent-indigo-600 cursor-pointer"
          />
          <div className="flex justify-between text-[11px] text-slate-500">
            <span>0.50 (Aggressive Merge)</span>
            <span>{defaultThreshold.toFixed(2)} (Default)</span>
            <span>0.95 (Strict Match)</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            value={draftScope}
            onChange={(e) => setDraftScope(e.target.value)}
            className="text-xs rounded-lg border border-slate-300 px-2.5 py-2 bg-white text-slate-700 font-medium"
          >
            <option value="global">Scope: City-Wide (Global)</option>
            <option value="ward">Scope: Same Ward Only</option>
          </select>

          <button
            type="button"
            disabled={reclustering}
            onClick={() => handleApplyThreshold(draftThreshold, draftScope)}
            className="text-xs font-semibold px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white transition"
          >
            {reclustering ? "Re-clustering..." : "Apply Threshold"}
          </button>

          {Math.abs(draftThreshold - defaultThreshold) > 0.001 && (
            <button
              type="button"
              disabled={reclustering}
              onClick={() => {
                setDraftThreshold(defaultThreshold);
                setDraftScope("global");
                handleApplyThreshold(defaultThreshold, "global");
              }}
              className="text-xs font-medium px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
            >
              Reset {defaultThreshold.toFixed(2)}
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-10 text-sm text-slate-400">
          No issue clusters match the current filters.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((cluster) => {
            const isExpanded = expandedId === cluster.cluster_id;
            return (
              <div
                key={cluster.cluster_id}
                className="rounded-xl border border-slate-200 hover:border-indigo-300 transition bg-slate-50/40"
              >
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-slate-500">
                        {cluster.cluster_id}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                          PRIORITY_STYLE[cluster.priority] || PRIORITY_STYLE.Low
                        }`}
                      >
                        {cluster.priority}
                      </span>
                      <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {cluster.department_name}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-900 text-white">
                        <Users className="w-3 h-3" />
                        {cluster.citizens_affected} Citizens Affected
                      </span>
                    </div>

                    <p className="text-sm font-medium text-slate-900">{cluster.canonical_title}</p>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="flex items-center gap-1 flex-wrap">
                        Languages:
                        {cluster.languages_present.map((lang) => (
                          <span
                            key={lang}
                            className={`px-1.5 py-0.5 rounded border text-[11px] font-semibold ${
                              LANGUAGE_META[lang]?.badgeClass || "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {LANGUAGE_META[lang]?.label || lang.toUpperCase()}
                          </span>
                        ))}
                      </span>
                      <span>•</span>
                      <span>Wards: {cluster.wards_affected.join(", ")}</span>
                      <span>•</span>
                      <span className="font-mono">
                        Cohesion: {(cluster.avg_similarity * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <select
                      value={cluster.status}
                      disabled={updatingId === cluster.cluster_id}
                      onChange={(e) => handleStatusChange(cluster.cluster_id, e.target.value)}
                      className="text-xs font-medium rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-700"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : cluster.cluster_id)}
                      className="inline-flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700"
                    >
                      {isExpanded ? (
                        <>
                          Hide Reports <ChevronUp className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          View {cluster.complaints.length} Reports <ChevronDown className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200 bg-white rounded-b-xl px-4 py-3 space-y-2">
                    {cluster.complaints.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs py-2 border-b last:border-b-0 border-slate-100"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-1.5 py-0.5 rounded border font-semibold ${
                                LANGUAGE_META[item.detected_language]?.badgeClass || "bg-slate-100"
                              }`}
                            >
                              {LANGUAGE_META[item.detected_language]?.label || item.detected_language.toUpperCase()}
                            </span>
                            <span className="font-semibold text-slate-700">{item.citizen_name}</span>
                            <span className="text-slate-400">• {item.ward} • {item.channel}</span>
                          </div>
                          <p className="text-slate-800 text-sm">{item.text}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={item.department_id}
                            disabled={correctingId === item.id}
                            onChange={(e) => handleCorrect(item.id, e.target.value)}
                            aria-label={`Department for ${item.id}`}
                            title="Correct the routing: teaches the department centroid"
                            className="text-[11px] rounded border border-slate-300 bg-white px-1.5 py-1"
                          >
                            {departments.map((d) => (
                              <option key={d.id} value={d.id}>{d.short_name}</option>
                            ))}
                          </select>
                          <span className="font-mono text-slate-500">
                            {item.id} ({(item.duplicate_similarity * 100).toFixed(1)}%)
                          </span>
                        </div>
                      </div>
                    ))}

                    <div className="pt-2">
                      {!related[cluster.cluster_id] ? (
                        <button
                          type="button"
                          onClick={() => loadRelated(cluster.cluster_id)}
                          className="text-xs font-medium text-indigo-700 hover:underline"
                        >
                          Show related issues (cosine, no model call)
                        </button>
                      ) : related[cluster.cluster_id].loading ? (
                        <span className="text-xs text-slate-500">Finding related issues…</span>
                      ) : (
                        <ul className="space-y-1 text-xs" data-testid="related-list">
                          {related[cluster.cluster_id].items.map((r) => (
                            <li key={r.cluster_id} className="flex justify-between gap-2">
                              <span className="truncate text-slate-700">
                                <span className="font-mono text-slate-400 mr-1.5">{r.cluster_id}</span>
                                {r.canonical_title}
                              </span>
                              <span className="font-mono text-slate-500 shrink-0">{r.similarity.toFixed(3)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
