import React from "react";
import { Activity, Cpu, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";

export default function ModelCallLog({ callStats }) {
  if (!callStats) return null;

  const isLive = callStats.active_mode === "param2_api";

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <Activity className="w-5 h-5 text-indigo-600" />
            Param 2 Embedding Call Transparency Log
          </h2>
          <p className="text-sm text-slate-500">
            Every embedding call flows strictly through{" "}
            <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded font-mono">backend/embedder.py</code>{" "}
            with zero secondary AI models or text generation.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border ${
            isLive
              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
              : "bg-amber-50 text-amber-800 border-amber-200"
          }`}
        >
          <Cpu className="w-3.5 h-3.5" />
          {isLive ? "LIVE: Param 2 API" : "DEMO FALLBACK (Update PARAM2_API_URL from BharatGen email)"}
        </span>
      </div>

      {callStats.last_api_error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <div className="font-semibold">Latest Live Endpoint Attempt Failed</div>
            <div className="font-mono mt-0.5 break-all">{callStats.last_api_error}</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-xs text-slate-500">Total Logged Calls</div>
          <div className="text-xl font-bold text-slate-900 font-mono">{callStats.total_calls}</div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-xs text-slate-500">Texts Embedded</div>
          <div className="text-xl font-bold text-slate-900 font-mono">{callStats.total_texts_embedded}</div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-xs text-slate-500">Tokens Processed</div>
          <div className="text-xl font-bold text-slate-900 font-mono">{callStats.total_tokens_used}</div>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-xs text-slate-500">Avg Latency</div>
          <div className="text-xl font-bold text-slate-900 font-mono">{callStats.avg_latency_ms} ms</div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider">
            <tr>
              <th className="px-3 py-2.5 text-left">Call</th>
              <th className="px-3 py-2.5 text-left">Purpose</th>
              <th className="px-3 py-2.5 text-left">Mode / Model</th>
              <th className="px-3 py-2.5 text-right">Batch</th>
              <th className="px-3 py-2.5 text-right">Dims</th>
              <th className="px-3 py-2.5 text-right">Tokens</th>
              <th className="px-3 py-2.5 text-right">Latency</th>
              <th className="px-3 py-2.5 text-left">Preview / Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {callStats.calls.map((call) => (
              <tr key={call.call_id} className="hover:bg-slate-50/70">
                <td className="px-3 py-2.5 font-mono font-semibold text-slate-700 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1">
                    {call.status === "success" ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-red-600" />
                    )}
                    #{call.call_id}
                  </span>
                </td>
                <td className="px-3 py-2.5 font-mono text-indigo-700 whitespace-nowrap">{call.purpose}</td>
                <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                  <div>{call.model}</div>
                  <div className="text-[11px] text-slate-400">{call.endpoint}</div>
                </td>
                <td className="px-3 py-2.5 text-right font-mono">{call.batch_size}</td>
                <td className="px-3 py-2.5 text-right font-mono">{call.dimensions}</td>
                <td className="px-3 py-2.5 text-right font-mono">
                  {call.tokens_used}{" "}
                  <span className="text-[10px] text-slate-400">({call.token_source})</span>
                </td>
                <td className="px-3 py-2.5 text-right font-mono">{call.latency_ms} ms</td>
                <td className="px-3 py-2.5 text-slate-600 max-w-xs truncate">
                  {call.error ? <span className="text-red-600">{call.error}</span> : call.text_previews?.[0] || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
