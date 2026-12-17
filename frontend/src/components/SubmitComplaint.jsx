import React, { useState } from "react";
import { Send, Sparkles, CheckCircle2, GitMerge, AlertCircle, Globe2, Award } from "lucide-react";
import { api, LANGUAGE_META, PRIORITY_STYLE } from "../api";
import DuplicateShield from "./DuplicateShield";

const SAMPLE_PRESETS = [
  {
    label: "HI • Potholes (Gandhi Market)",
    language: "hi",
    ward: "Ward 12",
    citizen_name: "राजेश कुमार",
    text: "गांधी मार्केट चौराहे के पास सड़क पर बड़े गड्ढे हैं, दोपहिया वाहन गिर रहे हैं।",
  },
  {
    label: "MIX • Water Pipe (Hinglish)",
    language: "code-mixed",
    ward: "Ward 6",
    citizen_name: "Aakash Verma",
    text: "Central Park gate ke paas drinking water pipeline burst ho gayi hai aur paani road pe beh raha hai.",
  },
  {
    label: "TA • Dirty Water (Sector 4)",
    language: "ta",
    ward: "Ward 4",
    citizen_name: "கவிதா தேவி",
    text: "செக்டர் 4 பகுதியில் குழாயில் இருந்து சேறு கலந்த துர்நாற்றம் வீசும் குடிநீர் வருகிறது.",
  },
  {
    label: "ML • Dark Streetlights (MG Road)",
    language: "ml",
    ward: "Ward 3",
    citizen_name: "ബിജു മേനോൻ",
    text: "എംജി റോഡിലെ തെരുവുവിളക്കുകൾ കത്താത്തതിനാൽ രാത്രിയിൽ യാത്ര അപകടകരമാണ്.",
  },
  {
    label: "MR • Park Swings (Rose Garden)",
    language: "mr",
    ward: "Ward 10",
    citizen_name: "अमोल शिंदे",
    text: "रोझ गार्डन बाल उद्यानातील झोके आणि बाउंड्री गेट तुटलेले असून मुलांना धोका आहे.",
  },
  {
    label: "EN • Flooding Drain (Ward 5)",
    language: "en",
    ward: "Ward 5",
    citizen_name: "Meera Kapoor",
    text: "Blocked stormwater drain in Ward 5 is overflowing sewage water onto the street.",
  },
];

export default function SubmitComplaint({ dedupThreshold = 0.78, matchScope = "global", onSubmitted }) {
  const [text, setText] = useState("");
  const [language, setLanguage] = useState("auto");
  const [ward, setWard] = useState("Ward 12");
  const [citizenName, setCitizenName] = useState("");
  const [channel, setChannel] = useState("web");
  const [scope, setScope] = useState(matchScope);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!text.trim() || text.trim().length < 4) {
      setError("Please describe the civic issue (at least 4 characters).");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.submitComplaint({
        text: text.trim(),
        language,
        ward: ward.trim() || "Ward 1",
        citizen_name: citizenName.trim() || "Anonymous Citizen",
        channel,
        match_scope: scope,
        dedup_threshold: dedupThreshold,
      });
      setResult(res);
      setText(""); // keeps the Duplicate Shield from matching the complaint we just filed
      if (onSubmitted) await onSubmitted(res);
    } catch (err) {
      setError(err.message || "Failed to submit complaint");
    } finally {
      setSubmitting(false);
    }
  }

  function applyPreset(preset) {
    setText(preset.text);
    setLanguage(preset.language);
    setWard(preset.ward);
    setCitizenName(preset.citizen_name);
    setError(null);
  }

  const runnerUps =
    result?.complaint?.runner_up_departments ||
    result?.complaint?.department_scores?.slice(1, 3) ||
    [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Citizen Intake Form */}
      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <Globe2 className="w-5 h-5 text-indigo-600" />
              Citizen Grievance Intake (EN • HI • ML • TA • MR • Code-Mixed)
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Zero-LLM centroid routing &amp; cross-lingual cosine deduplication powered solely by Param 2 Embedding.
            </p>
          </div>
        </div>

        {/* Quick Presets */}
        <div className="mb-5">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            Quick Multilingual &amp; Code-Mixed Presets
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className="text-xs px-3 py-1.5 rounded-full border border-indigo-200 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100 transition font-medium"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Complaint Description
            </label>
            <textarea
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Describe the civic issue in English, Hindi, Malayalam, Tamil, Marathi, or code-mixed text..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>

          <DuplicateShield text={text} ward={ward} scope={scope} threshold={dedupThreshold} />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="auto">Auto-detect</option>
                <option value="en">English (EN)</option>
                <option value="hi">हिन्दी (HI)</option>
                <option value="ml">മലയാളം (ML)</option>
                <option value="ta">தமிழ் (TA)</option>
                <option value="mr">मराठी (MR)</option>
                <option value="code-mixed">Code-Mixed</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Ward / Zone</label>
              <input
                type="text"
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                placeholder="Ward 12"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Citizen Name</label>
              <input
                type="text"
                value={citizenName}
                onChange={(e) => setCitizenName(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="web">Web Portal</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="mobile">Mobile App</option>
                <option value="helpline">Voice Helpline</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Dedup Scope</label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="global">City-Wide (Global)</option>
                <option value="ward">Same Ward Only</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-400 font-mono">
              Active Dedup Threshold: {dedupThreshold.toFixed(2)} ({scope})
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition"
            >
              <Send className="w-4 h-4" />
              {submitting ? "Embedding & Routing..." : "Submit Grievance"}
            </button>
          </div>
        </form>
      </div>

      {/* Right: Real-Time Param 2 Routing & Deduplication Result */}
      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col justify-between">
        {!result ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-10 text-slate-400">
            <Sparkles className="w-10 h-10 mb-3 text-slate-300" />
            <p className="text-sm font-medium text-slate-600">Live Routing &amp; Deduplication Preview</p>
            <p className="text-xs text-slate-400 max-w-xs mt-1">
              Submit a grievance to inspect the winning department centroid, top-2 runner-up scores,
              cosine cluster merge, and logged Param 2 call telemetry.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Recorded: {result.complaint.id}
              </span>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                  LANGUAGE_META[result.complaint.detected_language]?.badgeClass ||
                  "bg-slate-100 text-slate-700 border-slate-200"
                }`}
              >
                Detected: {LANGUAGE_META[result.complaint.detected_language]?.label || result.complaint.detected_language.toUpperCase()}
              </span>
            </div>

            {/* Primary Department Routing Card */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div>
                <div className="text-xs text-slate-500 font-medium flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-indigo-600" />
                  Assigned Department (Top Centroid)
                </div>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="text-base font-bold text-slate-900">
                    {result.complaint.department_name}
                  </span>
                  <span className="text-sm font-mono font-semibold text-indigo-700">
                    {(result.complaint.routing_confidence * 100).toFixed(1)}% ({result.complaint.routing_confidence.toFixed(4)})
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 overflow-hidden mt-1.5">
                  <div
                    className="h-full rounded-full bg-indigo-600"
                    style={{ width: `${Math.max(5, Math.min(100, result.complaint.routing_confidence * 100))}%` }}
                  />
                </div>
              </div>

              {/* Top-2 Runner-Up Departments per AGENTS.md */}
              <div className="border-t border-slate-200 pt-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Top-2 Runner-Up Departments
                </div>
                <div className="space-y-1.5">
                  {runnerUps.map((item, idx) => (
                    <div key={item.department_id} className="text-xs">
                      <div className="flex justify-between text-slate-600 mb-0.5">
                        <span className="truncate">
                          #{idx + 2} {item.department_name}
                        </span>
                        <span className="font-mono">
                          {(item.score * 100).toFixed(1)}% ({item.score.toFixed(4)})
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-slate-400"
                          style={{ width: `${Math.max(4, Math.min(100, item.score * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Deduplication Cluster Status */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-900">
                  <GitMerge className="w-3.5 h-3.5 text-indigo-600" />
                  {result.merged_with_existing
                    ? `Merged into Existing Cluster ${result.cluster.cluster_id}`
                    : `Created New Cluster ${result.cluster.cluster_id}`}
                </span>
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${
                    PRIORITY_STYLE[result.cluster.priority]
                  }`}
                >
                  {result.cluster.priority}
                </span>
              </div>
              <p className="text-xs text-slate-700 line-clamp-2">{result.cluster.canonical_title}</p>
              <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-slate-600">
                <span>
                  <strong>{result.cluster.citizens_affected}</strong> Citizens Affected
                </span>
                <span>•</span>
                <span>Languages: {result.cluster.languages_present.map((l) => l.toUpperCase()).join(", ")}</span>
                <span>•</span>
                <span className="font-mono">Threshold ≥ {result.dedup_threshold_used.toFixed(2)}</span>
              </div>
            </div>

            {/* Model Call Receipt */}
            {result.model_call && (
              <div className="text-xs text-slate-500 border-t border-slate-100 pt-3 flex items-center justify-between">
                <span>
                  Call #{result.model_call.call_id} • {result.model_call.mode}
                </span>
                <span className="font-mono">
                  {result.model_call.latency_ms} ms • {result.model_call.dimensions}d
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
