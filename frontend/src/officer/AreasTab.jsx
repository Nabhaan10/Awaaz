import React from "react";

function Heatmap({ title, matrix, rowLabel }) {
  if (!matrix || matrix.rows.length === 0) return null;
  const max = Math.max(1, ...matrix.values.flat());
  return (
    <div className="bg-surface rounded-xl border border-slate-200 p-4 overflow-x-auto">
      <h3 className="text-base font-semibold text-slate-900 mb-3">{title}</h3>
      <table className="text-xs w-full border-separate border-spacing-1">
        <thead>
          <tr>
            <th className="text-left text-slate-500 font-medium">{rowLabel}</th>
            {matrix.columns.map((c) => <th key={c} className="text-slate-500 font-medium px-1 text-center">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {matrix.rows.map((row, r) => (
            <tr key={row}>
              <td className="font-medium text-slate-700 whitespace-nowrap pr-2">{row}</td>
              {matrix.values[r].map((v, c) => (
                <td
                  key={matrix.columns[c]}
                  title={`${row}, ${matrix.columns[c]}: ${v}`}
                  className="text-center rounded-md h-8 min-w-[2.5rem] font-semibold"
                  style={{ background: v ? `rgba(15,118,110,${0.12 + 0.78 * (v / max)})` : "#f8fafc", color: v / max > 0.55 ? "#fff" : "#334155" }}
                >
                  {v || ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AreasTab({ insights }) {
  if (!insights) return <p className="text-slate-500">Loading…</p>;
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold text-slate-900">Where problems are</h2>
      <p className="text-sm text-slate-600">{insights.duplicates_avoided} repeat reports were combined, so your teams see each problem once.</p>
      <div className="grid gap-4 xl:grid-cols-2">
        <Heatmap title="Reports by area and department" matrix={insights.ward_department} rowLabel="Area" />
        <Heatmap title="Reports by language and department" matrix={insights.language_department} rowLabel="Language" />
      </div>
      <div className="bg-surface rounded-xl border border-slate-200 p-4">
        <h3 className="text-base font-semibold text-slate-900 mb-2">Busiest areas</h3>
        <ul className="space-y-1 text-sm">
          {insights.hotspots.map((h) => (
            <li key={h.ward} className="flex justify-between gap-3">
              <span className="font-medium text-slate-800">{h.ward}</span>
              <span className="text-slate-600">{h.complaints} reports, mostly {h.top_department}</span>
            </li>
          ))}
        </ul>
      </div>
      {insights.cohesion_alerts.length > 0 && (
        <div className="bg-amber-50 rounded-xl border border-amber-300 p-4">
          <h3 className="text-base font-semibold text-amber-900 mb-2">Please look at these issues: a report may not belong</h3>
          <ul className="space-y-1 text-sm text-slate-800">
            {insights.cohesion_alerts.map((a) => <li key={a.cluster_id}><span className="font-mono mr-2">{a.cluster_id}</span>“{a.weakest_text}”</li>)}
          </ul>
        </div>
      )}
    </section>
  );
}
