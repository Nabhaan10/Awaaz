import React from "react";
import { useTheme } from "../theme/theme";

function Heatmap({ title, matrix, rowLabel }) {
  const { dark } = useTheme();
  if (!matrix || matrix.rows.length === 0) return null;
  const max = Math.max(1, ...matrix.values.flat());

  return (
    <div className="bg-surface rounded-xl border border-slate-200 p-4 min-w-0">
      <h3 className="text-base font-semibold text-slate-900 mb-3">{title}</h3>
      <div className="w-full overflow-x-auto pb-1">
        <table className="text-[11px] sm:text-xs w-full border-separate border-spacing-1">
          <thead>
            <tr>
              <th className="text-left text-slate-500 font-medium pr-2 whitespace-nowrap">{rowLabel}</th>
              {matrix.columns.map((c) => (
                <th key={c} className="text-slate-500 font-medium px-1 py-1 text-center whitespace-nowrap">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((row, r) => (
              <tr key={row}>
                <td className="font-medium text-slate-700 whitespace-nowrap pr-2">{row}</td>
                {matrix.values[r].map((v, c) => {
                  const ratio = v / max;
                  const cellStyle = v
                    ? {
                        background: dark
                          ? `rgba(20, 184, 166, ${0.22 + 0.65 * ratio})`
                          : `rgba(15, 118, 110, ${0.14 + 0.76 * ratio})`,
                        border: dark
                          ? "1px solid rgba(20, 184, 166, 0.35)"
                          : "1px solid rgba(15, 118, 110, 0.20)",
                        color: dark || ratio > 0.55 ? "#ffffff" : "#115e59",
                      }
                    : {
                        background: dark ? "rgba(255, 255, 255, 0.04)" : "rgba(15, 23, 42, 0.03)",
                        border: dark ? "1px solid rgba(255, 255, 255, 0.08)" : "1px solid rgba(15, 23, 42, 0.08)",
                        color: dark ? "rgba(226, 232, 240, 0.4)" : "#94a3b8",
                      };

                  return (
                    <td
                      key={matrix.columns[c]}
                      title={`${row}, ${matrix.columns[c]}: ${v}`}
                      className="text-center rounded-md h-8 min-w-[2.25rem] px-1.5 font-semibold"
                      style={cellStyle}
                    >
                      {v || "0"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AreasTab({ insights }) {
  if (!insights) return <p className="text-slate-500">Loading…</p>;
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold text-slate-900">Where problems are</h2>
      <p className="text-sm text-slate-600">{insights.duplicates_avoided} repeat reports were combined, so your teams see each problem once.</p>
      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4">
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
