import React, { useEffect, useRef, useState } from "react";
import { ShieldCheck, ShieldAlert, Loader2 } from "lucide-react";
import { api, PRIORITY_STYLE } from "../api";

const MIN_CHARS = 12;
const DEBOUNCE_MS = 1200;

/**
 * Live dry-run while the citizen types: where this will route and which open issues it would join.
 * Each check is one logged Param 2 call (purpose: preview_duplicate_check); nothing is saved.
 */
export default function DuplicateShield({ text, ward, scope, threshold }) {
  const [state, setState] = useState({ status: "idle", data: null, error: null });
  const seq = useRef(0);

  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed.length < MIN_CHARS) {
      setState({ status: "idle", data: null, error: null });
      return undefined;
    }
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      setState((s) => ({ ...s, status: "loading", error: null }));
      try {
        const data = await api.previewComplaint({
          text: trimmed,
          ward: ward.trim() || "Ward 1",
          match_scope: scope,
          dedup_threshold: threshold,
        });
        if (mine === seq.current) setState({ status: "ready", data, error: null });
      } catch (err) {
        if (mine === seq.current) setState({ status: "error", data: null, error: err.message });
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, ward, scope, threshold]);

  const { status, data, error } = state;
  if (status === "idle") {
    return (
      <p className="text-xs text-slate-400" data-testid="shield-idle">
        Duplicate Shield: keep typing (≥ {MIN_CHARS} characters) to see if this issue is already reported.
      </p>
    );
  }
  if (status === "error") {
    return <p className="text-xs text-red-600">Duplicate check unavailable: {error}</p>;
  }
  if (!data) {
    return (
      <p className="text-xs text-slate-500 inline-flex items-center gap-1.5">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking for existing reports…
      </p>
    );
  }

  const top = data.nearby_clusters[0];
  return (
    <div
      data-testid="shield-result"
      className={`rounded-xl border p-3 text-xs space-y-2 ${
        data.would_merge ? "border-amber-300 bg-amber-50" : "border-emerald-200 bg-emerald-50/60"
      } ${status === "loading" ? "opacity-60" : ""}`}
    >
      <div className="flex items-center justify-between gap-2 font-semibold">
        <span className="inline-flex items-center gap-1.5 text-slate-900">
          {data.would_merge ? (
            <ShieldAlert className="w-4 h-4 text-amber-600" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          )}
          {data.would_merge
            ? `Already reported: you'd join ${top.cluster_id} (${top.citizens_affected} citizens)`
            : "No matching open issue: this would start a new one"}
        </span>
        <span className="font-mono text-slate-600">≥ {data.dedup_threshold_used.toFixed(2)}</span>
      </div>
      <div className="text-slate-700">
        Routes to <strong>{data.department_name}</strong> ({(data.routing_confidence * 100).toFixed(1)}%)
        {data.needs_review && <span className="ml-1 text-amber-700">• low confidence, an officer will confirm</span>}
      </div>
      {data.nearby_clusters.length > 0 && (
        <ul className="space-y-1">
          {data.nearby_clusters.map((n) => (
            <li key={n.cluster_id} className="flex items-center justify-between gap-2">
              <span className="truncate text-slate-700">
                <span className={`mr-1.5 px-1.5 py-0.5 rounded border ${PRIORITY_STYLE[n.priority]}`}>{n.priority}</span>
                {n.canonical_title}
              </span>
              <span className={`font-mono shrink-0 ${n.would_merge ? "text-amber-700 font-semibold" : "text-slate-500"}`}>
                {n.similarity.toFixed(3)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
