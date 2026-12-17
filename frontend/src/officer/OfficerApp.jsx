import ThemeToggle from "../theme/ThemeToggle";
import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, Landmark, LogOut } from "lucide-react";
import { api, officerSession } from "../api";
import IssuesTab from "./IssuesTab";
import CheckTab from "./CheckTab";
import AreasTab from "./AreasTab";
import SearchTab from "./SearchTab";
import ImportTab from "./ImportTab";

export function OfficerLogin({ onLoggedIn, title = "Officer sign in" }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    officerSession.set(key.trim());
    try {
      await api.checkOfficerKey();
      onLoggedIn();
    } catch (err) {
      officerSession.clear();
      setError(err?.status === 503 ? "Officer access has not been set up on this server yet." : err?.status === 401 ? "That access key is not correct." : "Could not connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function fillAndEnterDemo() {
    setBusy(true);
    setError("");
    try {
      let demoKey = import.meta.env.VITE_DEMO_OFFICER_KEY || "";
      if (!demoKey) {
        const res = await api.demoLogin();
        demoKey = res?.officer_key || "";
      }
      if (!demoKey) throw new Error("missing");
      setKey(demoKey);
      officerSession.set(demoKey);
      await api.checkOfficerKey();
      onLoggedIn();
    } catch (err) {
      officerSession.clear();
      setError(
        err?.status === 503
          ? "Officer access has not been set up on this server yet."
          : err?.status === 403
            ? "Demo login is disabled in strict production mode. Enter the access key manually."
            : "Could not load demo credentials. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm bg-surface rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center gap-2 text-brand-900">
          <Landmark className="w-7 h-7" aria-hidden="true" />
          <h1 className="text-xl font-bold">{title}</h1>
        </div>
        <label className="block text-sm font-medium text-slate-700" htmlFor="officer-key">Access key</label>
        <input id="officer-key" type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="current-password" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base" />
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy || !key.trim()} className="w-full rounded-lg bg-brand-700 hover:bg-brand-800 text-white font-semibold py-2.5 disabled:opacity-60">
          {busy ? "Checking…" : "Sign in"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={fillAndEnterDemo}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-brand-300 bg-brand-50 hover:bg-brand-100 text-brand-900 font-semibold py-2.5 text-sm transition disabled:opacity-60"
        >
          <KeyRound className="w-4 h-4" aria-hidden="true" />
          Fill Demo Officer Credentials
        </button>
        <a href="#/" className="block text-center text-sm text-slate-500 hover:underline">Back to citizen page</a>
      </form>
    </div>
  );
}

const TABS = [
  { id: "issues", label: "Issues" },
  { id: "check", label: "Needs your check" },
  { id: "areas", label: "Where problems are" },
  { id: "search", label: "Search" },
  { id: "import", label: "Import" },
];

export default function OfficerApp() {
  const [authed, setAuthed] = useState(Boolean(officerSession.get()));
  const [tab, setTab] = useState("issues");
  const [data, setData] = useState({ stats: null, departments: [], clusters: [], queue: null, insights: null });
  const [error, setError] = useState("");

  const logout = useCallback(() => {
    officerSession.clear();
    setAuthed(false);
  }, []);

  const load = useCallback(async () => {
    try {
      const [stats, departments, clusters, queue, insights] = await Promise.all([
        api.getStats(), api.getDepartments(), api.getClusters(), api.getReviewQueue(), api.getInsights(),
      ]);
      setData({ stats, departments, clusters, queue, insights });
      setError("");
    } catch (err) {
      if (err?.status === 401) logout();
      else setError("Could not load data. Please refresh in a minute.");
    }
  }, [logout]);

  useEffect(() => {
    if (authed) load();
  }, [authed, load]);

  if (!authed) return <OfficerLogin onLoggedIn={() => setAuthed(true)} />;

  const { stats, departments, clusters, queue, insights } = data;
  const urgent = clusters.filter((c) => c.priority === "Critical" && c.status !== "resolved").length;
  const kpi = [
    ["Complaints received", stats?.total_complaints ?? "–"],
    ["Separate issues", stats?.total_clusters ?? "–"],
    ["Urgent issues", urgent],
    ["Needs your check", queue?.total ?? 0],
  ];

  return (
    <div className="min-h-screen bg-canvas text-slate-900">
      <header className="bg-surface border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <a href="#/" className="w-9 h-9 rounded-lg bg-brand-600 text-white inline-flex items-center justify-center" aria-label="Citizen Home"><Landmark className="w-5 h-5" aria-hidden="true" /></a>
            <h1 className="text-lg font-bold">Awaaz · Officer desk</h1>
          </div>
          <div className="flex items-center gap-2">
            <a href="#/" className="text-sm font-medium px-3 py-2 rounded-lg text-slate-600 hover:bg-slate-100">Citizen portal</a>
            <ThemeToggle />
            <button type="button" onClick={logout} className="inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-100">
              <LogOut className="w-4 h-4" aria-hidden="true" /> Sign out
            </button>
          </div>
        </div>
        <nav className="max-w-6xl mx-auto px-4 flex flex-wrap gap-1" aria-label="Officer sections">
          {TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-current={tab === t.id ? "page" : undefined}
              className={`px-4 py-2.5 text-sm font-medium rounded-lg mb-2 ${tab === t.id ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
              {t.label}{t.id === "check" && queue?.total ? ` (${queue.total})` : ""}
            </button>
          ))}
        </nav>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-5">
        {error && <p role="alert" className="rounded-lg bg-red-50 border border-red-200 text-red-800 px-4 py-3 text-sm">{error}</p>}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {kpi.map(([label, value]) => (
            <div key={label} className="bg-surface rounded-xl border border-slate-200 p-4">
              <div className="text-sm text-slate-600">{label}</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{value}</div>
            </div>
          ))}
        </div>
        {tab === "issues" && <IssuesTab clusters={clusters} departments={departments} onDataChanged={load} />}
        {tab === "check" && <CheckTab queue={queue} departments={departments} onDataChanged={load} />}
        {tab === "areas" && <AreasTab insights={insights} />}
        {tab === "search" && <SearchTab departments={departments} />}
        {tab === "import" && <ImportTab onDataChanged={load} />}
      </main>
    </div>
  );
}
