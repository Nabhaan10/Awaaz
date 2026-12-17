import React, { useState } from "react";
import { api } from "../api";

export default function ImportTab({ onDataChanged }) {
  const [raw, setRaw] = useState("");
  const [ward, setWard] = useState("Ward 1");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const lines = raw.split("\n").map((l) => l.trim()).filter((l) => l.length >= 4);

  async function run() {
    setBusy(true);
    setError("");
    try {
      setResult(await api.bulkImport({ items: lines.slice(0, 200).map((text) => ({ text, ward: ward.trim() || "Ward 1" })) }));
      setRaw("");
      await onDataChanged();
    } catch {
      setError("Import failed. Nothing was saved. Please try again in a minute.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Import old complaints</h2>
        <p className="text-sm text-slate-600">Paste complaints from your older records, one per line (up to 200, in any language). They are sorted into departments and combined with matching issues.</p>
      </div>
      <textarea rows={8} value={raw} onChange={(e) => setRaw(e.target.value)} aria-label="Complaints, one per line" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
      <div className="flex items-center justify-between gap-3">
        <label className="text-sm text-slate-700">Area for these complaints{" "}
          <input value={ward} onChange={(e) => setWard(e.target.value)} aria-label="Area for imported complaints" className="ml-2 rounded-lg border border-slate-300 px-3 py-1.5 text-sm w-36" />
        </label>
        <button type="button" disabled={busy || lines.length === 0} onClick={run} className="rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-5 py-2.5 disabled:opacity-50">
          {busy ? "Importing…" : `Import ${lines.length} complaint${lines.length === 1 ? "" : "s"}`}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {result && (
        <p className="text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3" data-testid="import-result">
          Imported {result.imported} complaints: {result.merged} joined existing issues and {result.new_clusters} started new issues.
          {result.needs_review > 0 && ` ${result.needs_review} need your check.`}
        </p>
      )}
    </section>
  );
}
