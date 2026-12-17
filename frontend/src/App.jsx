import React, { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  RefreshCw,
  MessageSquarePlus,
  Building2,
  Activity,
  Compass,
  Languages,
  AlertTriangle,
  BarChart3,
} from "lucide-react";
import { api, LANGUAGE_META } from "./api";
import SubmitComplaint from "./components/SubmitComplaint";
import ClusterBoard from "./components/ClusterBoard";
import SemanticSearch from "./components/SemanticSearch";
import EmbeddingMap from "./components/EmbeddingMap";
import ModelCallLog from "./components/ModelCallLog";
import Insights from "./components/Insights";

export default function App() {
  const [activeTab, setActiveTab] = useState("command");
  const [stats, setStats] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [embeddingData, setEmbeddingData] = useState(null);
  const [callStats, setCallStats] = useState(null);
  const [dedupThreshold, setDedupThreshold] = useState(0.78);
  const [matchScope, setMatchScope] = useState("global");
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState(null);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [statsRes, deptRes, clusterRes, embRes, callsRes] = await Promise.all([
        api.getStats(),
        api.getDepartments(),
        api.getClusters(),
        api.getEmbeddings2D(),
        api.getModelCalls(),
      ]);
      setStats(statsRes);
      if (statsRes?.dedup_threshold) {
        setDedupThreshold(statsRes.dedup_threshold);
      }
      setDepartments(deptRes);
      setClusters(clusterRes);
      setEmbeddingData(embRes);
      setCallStats(callsRes);
    } catch (err) {
      setError(err.message || "Unable to reach PolyDesk backend API");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleStatusChange(clusterId, nextStatus) {
    await api.updateClusterStatus(clusterId, nextStatus);
    await loadAll();
  }

  async function handleThresholdApply(nextThreshold, nextScope) {
    const res = await api.reclusterClusters({
      threshold: nextThreshold,
      match_scope: nextScope,
    });
    setDedupThreshold(nextThreshold);
    setMatchScope(nextScope);
    setClusters(res.clusters);
    const [statsRes, embRes] = await Promise.all([api.getStats(), api.getEmbeddings2D()]);
    setStats(statsRes);
    setEmbeddingData(embRes);
  }

  async function handleResetSeed() {
    setResetting(true);
    try {
      await api.resetSeed();
      await loadAll();
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Command Header */}
      <header className="bg-slate-950 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-900/50">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight">PolyDesk</h1>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                  BharatGen Embeddathon 2026 • Param 2 Only
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Zero-LLM Multilingual Grievance Deduplicator &amp; Auto-Router (EN • HI • ML • TA • MR • Code-Mixed)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {stats && (
              <span
                className={`text-xs font-medium px-3 py-1.5 rounded-full border ${
                  stats.active_mode === "param2_api"
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                }`}
              >
                {stats.active_mode === "param2_api" ? "Live Param 2 API" : "Fallback Local Math Mode"}
              </span>
            )}
            <button
              type="button"
              onClick={handleResetSeed}
              disabled={resetting}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${resetting ? "animate-spin" : ""}`} />
              {resetting ? "Resetting..." : "Reset Seed Data"}
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap gap-1 border-t border-slate-800/80 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab("command")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-xl transition ${
              activeTab === "command"
                ? "bg-slate-50 text-slate-900"
                : "text-slate-300 hover:text-white hover:bg-slate-900"
            }`}
          >
            <Building2 className="w-4 h-4" />
            Municipal Command Center
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("citizen")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-xl transition ${
              activeTab === "citizen"
                ? "bg-slate-50 text-slate-900"
                : "text-slate-300 hover:text-white hover:bg-slate-900"
            }`}
          >
            <MessageSquarePlus className="w-4 h-4" />
            Citizen Portal
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("map")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-xl transition ${
              activeTab === "map"
                ? "bg-slate-50 text-slate-900"
                : "text-slate-300 hover:text-white hover:bg-slate-900"
            }`}
          >
            <Compass className="w-4 h-4" />
            2D Embedding Map
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("insights")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-xl transition ${
              activeTab === "insights"
                ? "bg-slate-50 text-slate-900"
                : "text-slate-300 hover:text-white hover:bg-slate-900"
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Insights &amp; Review
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("telemetry")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-xl transition ${
              activeTab === "telemetry"
                ? "bg-slate-50 text-slate-900"
                : "text-slate-300 hover:text-white hover:bg-slate-900"
            }`}
          >
            <Activity className="w-4 h-4" />
            Model Call Log
            {stats && (
              <span className="ml-1 text-xs font-mono px-1.5 py-0.5 rounded-full bg-indigo-600 text-white">
                {stats.model_calls_count}
              </span>
            )}
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {error} — Ensure the FastAPI backend is running on port 8000.
          </div>
        )}

        {stats?.last_api_error && (
          <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Live Param 2 endpoint unreachable:</strong>{" "}
              <span className="font-mono">{stats.last_api_error}</span> — Update{" "}
              <code className="bg-amber-100 px-1 rounded">PARAM2_API_URL</code> in{" "}
              <code className="bg-amber-100 px-1 rounded">.env</code> from your BharatGen email and click{" "}
              <strong>Reset Seed Data</strong>.
            </div>
          </div>
        )}

        {/* KPI Ribbon */}
        {stats && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Total Citizen Reports</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{stats.total_complaints}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Unique Actionable Clusters</div>
              <div className="text-2xl font-bold text-indigo-700 mt-1">{stats.total_clusters}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Duplicate Noise Reduced</div>
              <div className="text-2xl font-bold text-emerald-700 mt-1">{stats.dedup_reduction_pct}%</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500 flex items-center gap-1">
                <Languages className="w-3.5 h-3.5" /> Active Languages
              </div>
              <div className="text-xs font-bold text-slate-900 mt-2 flex flex-wrap gap-1">
                {stats.languages_active.map((l) => (
                  <span
                    key={l}
                    className={`px-1.5 py-0.5 rounded border ${
                      LANGUAGE_META[l]?.badgeClass || "bg-slate-100"
                    }`}
                  >
                    {LANGUAGE_META[l]?.label || l.toUpperCase()}
                  </span>
                ))}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Logged Param 2 Calls</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 font-mono">
                {stats.model_calls_count}
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
            Loading PolyDesk workspace...
          </div>
        ) : (
          <>
            {activeTab === "command" && (
              <div className="space-y-6">
                <SemanticSearch departments={departments} onSearchExecuted={loadAll} />
                <ClusterBoard
                  clusters={clusters}
                  departments={departments}
                  dedupThreshold={dedupThreshold}
                  matchScope={matchScope}
                  onThresholdApply={handleThresholdApply}
                  onStatusChange={handleStatusChange}
                  onDataChanged={loadAll}
                  defaultThreshold={stats?.dedup_threshold ?? 0.78}
                />
              </div>
            )}

            {activeTab === "citizen" && (
              <SubmitComplaint
                dedupThreshold={dedupThreshold}
                matchScope={matchScope}
                onSubmitted={loadAll}
              />
            )}

            {activeTab === "map" && (
              <EmbeddingMap embeddingData={embeddingData} departments={departments} />
            )}

            {activeTab === "insights" && <Insights departments={departments} onDataChanged={loadAll} />}

            {activeTab === "telemetry" && <ModelCallLog callStats={callStats} />}
          </>
        )}
      </main>
    </div>
  );
}
