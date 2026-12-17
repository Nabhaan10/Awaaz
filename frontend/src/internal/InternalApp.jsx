import React, { useEffect, useState } from "react";
import { api, officerSession } from "../api";
import { OfficerLogin } from "../officer/OfficerApp";
import EmbeddingMap from "./EmbeddingMap";
import ModelCallLog from "./ModelCallLog";

/**
 * Engineering/audit view (not linked from anywhere). Shows the semantic map and the model-call log
 * that the hackathon documentation refers to. Same officer key as the desk.
 */
export default function InternalApp() {
  const [authed, setAuthed] = useState(Boolean(officerSession.get()));
  const [data, setData] = useState(null);
  const [view, setView] = useState("map");

  useEffect(() => {
    if (!authed) return;
    Promise.all([api.getEmbeddings2D(), api.getDepartments(), api.getModelCalls()])
      .then(([embeddingData, departments, callStats]) => setData({ embeddingData, departments, callStats }))
      .catch(() => {
        officerSession.clear();
        setAuthed(false);
      });
  }, [authed]);

  if (!authed) return <OfficerLogin title="Engineering view" onLoggedIn={() => setAuthed(true)} />;
  return (
    <div className="min-h-screen bg-slate-50 p-4 max-w-7xl mx-auto space-y-4">
      <div className="flex gap-2">
        <button type="button" onClick={() => setView("map")} className="px-3 py-1.5 text-sm rounded border bg-surface">Semantic map</button>
        <button type="button" onClick={() => setView("calls")} className="px-3 py-1.5 text-sm rounded border bg-surface">Model call log</button>
        <a href="#/officer" className="ml-auto text-sm text-slate-500 hover:underline self-center">Officer desk</a>
      </div>
      {!data ? <p>Loading…</p> : view === "map" ? <EmbeddingMap embeddingData={data.embeddingData} departments={data.departments} /> : <ModelCallLog callStats={data.callStats} />}
    </div>
  );
}
