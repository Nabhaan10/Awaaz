import React, { useState } from "react";
import { Search } from "lucide-react";
import { api, LANGUAGE_META } from "../api";

function matchLabel(score) {
  if (score >= 0.8) return "Very close match";
  if (score >= 0.65) return "Close match";
  return "Possible match";
}

export default function SearchTab({ departments }) {
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [res, setRes] = useState(null);

  async function run(e) {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true);
    setError("");
    try {
      setRes(await api.searchComplaints({ query: q.trim(), top_k: 12, department_id: dept || null }));
    } catch {
      setError("Search is unavailable right now. Please try again in a minute.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Search all complaints</h2>
        <p className="text-sm text-slate-600">Type in any language. You will also find complaints written in other languages that describe the same thing.</p>
      </div>
      <form onSubmit={run} className="flex flex-col sm:flex-row gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" placeholder="Example: water pipe burst" className="flex-1 rounded-lg border border-slate-300 px-4 py-2.5 text-base" />
        <select aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)} className="rounded-lg border border-slate-300 bg-surface px-3 py-2.5 text-sm">
          <option value="">All departments</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.short_name}</option>)}
        </select>
        <button type="submit" disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-700 hover:bg-brand-800 text-white font-semibold px-5 py-2.5 disabled:opacity-60">
          <Search className="w-4 h-4" aria-hidden="true" /> {busy ? "Searching…" : "Search"}
        </button>
      </form>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {res && res.results.length === 0 && <p className="text-slate-500">Nothing found. Try different words.</p>}
      <ul className="space-y-2">
        {(res?.results ?? []).map((r) => (
          <li key={r.complaint.id} className="rounded-xl border border-slate-200 bg-surface p-4 text-sm" data-testid="search-hit">
            <p className="text-base text-slate-900">{r.complaint.text}</p>
            <p className="text-xs text-slate-500 mt-1">
              {matchLabel(r.similarity)} · {r.complaint.department_name} · {r.complaint.ward} · {LANGUAGE_META[r.complaint.detected_language]?.name || r.complaint.detected_language} · {r.cluster_citizens_affected} people affected
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
