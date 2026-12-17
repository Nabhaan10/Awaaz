import React, { useState } from "react";
import { api } from "../api";

/** Complaints we were not sure how to route. An officer's choice also teaches future routing. */
export default function CheckTab({ queue, departments, onDataChanged }) {
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState(0);
  const [error, setError] = useState("");

  async function choose(id, departmentId) {
    setBusy(id);
    setError("");
    try {
      await api.correctDepartment(id, departmentId);
      setDone((n) => n + 1);
      await onDataChanged();
    } catch {
      setError("Could not save. Please try again.");
    } finally {
      setBusy("");
    }
  }

  const items = queue?.items ?? [];
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Needs your check</h2>
        <p className="text-sm text-slate-600">We were not sure which department these belong to. Please pick the right one; the system gets better with each choice.</p>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {done > 0 && <p className="text-sm font-semibold text-brand-900" data-testid="check-done">{done} confirmed. Thank you.</p>}
      {items.length === 0 ? (
        <p className="text-slate-500 py-8 text-center">Nothing needs checking right now.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-surface">
          {items.map((c) => (
            <li key={c.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-base text-slate-900">{c.text}</p>
                <p className="text-xs text-slate-500">{c.ward} · <span className="font-mono">{c.id}</span> · Suggested: {c.department_name}</p>
              </div>
              <select
                aria-label={`Department for ${c.id}`}
                defaultValue={c.department_id}
                disabled={busy === c.id}
                onChange={(e) => choose(c.id, e.target.value)}
                className="text-sm rounded-lg border border-slate-300 bg-surface px-3 py-2 shrink-0"
              >
                {departments.map((d) => <option key={d.id} value={d.id}>{d.short_name}</option>)}
              </select>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
