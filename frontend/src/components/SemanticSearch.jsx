import React, { useState } from "react";
import { Search, Sparkles } from "lucide-react";
import { api, LANGUAGE_META, PRIORITY_STYLE } from "../api";

const QUICK_QUERIES = [
  "water pipe burst",
  "dangerous potholes on road",
  "गंदा और बदबूदार पानी",
  "மின்சாரம் துண்டிப்பு டிரான்ஸ்பார்மர்",
  "ഓടയും വെള്ളക്കെട്ടും",
  "पार्क में झूले और गेट टूटे",
];

export default function SemanticSearch({ departments, onSearchExecuted }) {
  const [query, setQuery] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [language, setLanguage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [response, setResponse] = useState(null);

  async function runSearch(overrideQuery) {
    const q = (overrideQuery !== undefined ? overrideQuery : query).trim();
    if (q.length < 2) return;
    if (overrideQuery !== undefined) setQuery(q);

    setLoading(true);
    setError(null);
    try {
      const res = await api.searchComplaints({
        query: q,
        top_k: 12,
        department_id: departmentId || null,
        language: language || null,
      });
      setResponse(res);
      if (onSearchExecuted) await onSearchExecuted(res);
    } catch (err) {
      setError(err.message || "Search failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
          <Search className="w-5 h-5 text-indigo-600" />
          Cross-Lingual Officer Semantic Search
        </h2>
        <p className="text-sm text-slate-500">
          Search across EN, HI, ML, TA, MR, and code-mixed grievances using any language query.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
        className="flex flex-col md:flex-row gap-2.5 mb-3"
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search civic issues in EN, HI, ML, TA, MR, or code-mixed..."
          className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />

        <select
          value={departmentId}
          onChange={(e) => setDepartmentId(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white text-slate-700"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.short_name}
            </option>
          ))}
        </select>

        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white text-slate-700"
        >
          <option value="">All Languages</option>
          <option value="en">EN</option>
          <option value="hi">HI</option>
          <option value="ml">ML</option>
          <option value="ta">TA</option>
          <option value="mr">MR</option>
          <option value="code-mixed">MIX</option>
        </select>

        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition"
        >
          {loading ? "Searching..." : "Search"}
        </button>
      </form>

      {/* Quick cross-lingual query pills */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <span className="text-xs text-slate-400 flex items-center gap-1">
          <Sparkles className="w-3 h-3" /> Try:
        </span>
        {QUICK_QUERIES.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => runSearch(q)}
            className="text-xs px-2.5 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 border border-slate-200 transition"
          >
            {q}
          </button>
        ))}
      </div>

      {error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 mb-4">
          {error}
        </div>
      )}

      {response && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500 border-b border-slate-100 pb-2">
            <span>
              Found <strong>{response.total_matches}</strong> cross-lingual matches for{" "}
              <span className="font-medium text-slate-800">&ldquo;{response.query}&rdquo;</span> (query lang:{" "}
              {response.detected_query_language.toUpperCase()})
            </span>
            {response.model_call && (
              <span className="font-mono">
                Call #{response.model_call.call_id} • {response.model_call.latency_ms} ms
              </span>
            )}
          </div>

          {response.results.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-400">
              No semantic matches above similarity threshold.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {response.results.map(({ complaint, similarity, cluster_citizens_affected, cluster_priority }) => (
                <div key={complaint.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`px-1.5 py-0.5 rounded border font-semibold ${
                          LANGUAGE_META[complaint.detected_language]?.badgeClass || "bg-slate-100"
                        }`}
                      >
                        {LANGUAGE_META[complaint.detected_language]?.label || complaint.detected_language.toUpperCase()}
                      </span>
                      <span className="font-medium text-indigo-700">{complaint.department_name}</span>
                      <span className="text-slate-400">• {complaint.ward}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full border font-semibold ${
                          PRIORITY_STYLE[cluster_priority] || PRIORITY_STYLE.Low
                        }`}
                      >
                        {cluster_priority} ({cluster_citizens_affected} affected)
                      </span>
                    </div>
                    <p className="text-sm text-slate-900">{complaint.text}</p>
                  </div>

                  <div className="shrink-0 text-right">
                    <div className="text-sm font-mono font-bold text-indigo-700">
                      {(similarity * 100).toFixed(1)}%
                    </div>
                    <div className="text-[11px] text-slate-400">cosine sim</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
