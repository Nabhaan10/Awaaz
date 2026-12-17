import React, { useEffect, useState } from "react";
import { Send, Copy, Check, Users } from "lucide-react";
import { publicApi, errorKey } from "../api";
import { useAuth } from "../auth/AuthContext";
import { useI18n } from "../i18n";
import DuplicateHint from "./DuplicateHint";
import { btnPrimary, btnSecondary, DepartmentName, ErrorNote, inputCls, StatusStepper } from "./shared";

function Success({ result, onAnother, onTrack }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(result.complaint_id);
      setCopied(true);
    } catch {
      // clipboard blocked: the number is on screen and can be copied by hand
    }
  }

  return (
    <section className="space-y-6" aria-live="polite" data-testid="success">
      <div className="rounded-2xl bg-brand-50 border-2 border-brand-300 p-6 text-center space-y-3">
        <h2 className="text-2xl font-bold text-brand-900">{t("success.title")}</h2>
        <p className="text-base text-slate-700">{t("success.number")}</p>
        <p className="text-3xl font-mono font-bold tracking-wider text-slate-900 break-all" data-testid="complaint-number">
          {result.complaint_id}
        </p>
        <p className="text-base text-slate-700">{t("success.save")}</p>
        {user ? (
          <p className="text-sm font-semibold text-brand-900" data-testid="saved-note">
            {t("report.saved")} <a className="underline" href="#/history">{t("nav.history")}</a>
          </p>
        ) : (
          <p className="text-sm text-slate-600" data-testid="login-tip">
            <a className="font-semibold underline" href="#/login">{t("report.loginTip")}</a>
          </p>
        )}
        <button type="button" className={btnSecondary} onClick={copy}>
          {copied ? <Check className="w-5 h-5" aria-hidden="true" /> : <Copy className="w-5 h-5" aria-hidden="true" />}
          {copied ? t("success.copied") : t("success.copy")}
        </button>
      </div>

      <div className="rounded-2xl bg-surface border-2 border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-lg font-semibold text-slate-900">
            {t("success.sentTo", { dept: "" })}
            <DepartmentName id={result.department_id} fallback={result.department_name} />
          </p>
          {typeof result.routing_confidence === "number" && result.routing_confidence > 0 && (
            <span
              data-testid="routing-confidence-badge"
              className="text-xs font-mono font-semibold px-2.5 py-1 rounded-full bg-brand-50 text-brand-900 border border-brand-200"
            >
              {t("success.confidenceBadge", { pct: Math.round(result.routing_confidence * 100) })}
            </span>
          )}
        </div>
        {result.already_reported && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 space-y-1">
            <p className="text-sm font-semibold text-amber-900" data-testid="merged-note">
              {t("success.mergedNote", { n: Math.max(1, (result.people_affected || 2) - 1) })}
            </p>
            <p className="text-sm text-slate-700">{t("success.alreadyReported")}</p>
          </div>
        )}
        {result.people_affected > 1 && (
          <p className="inline-flex items-center gap-2 text-base font-semibold text-slate-800">
            <Users className="w-5 h-5" aria-hidden="true" /> {t("success.people", { n: result.people_affected })}
          </p>
        )}
        <StatusStepper status={result.status} />
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <button type="button" className={btnPrimary} onClick={onAnother}>{t("success.another")}</button>
        <button type="button" className={btnSecondary} onClick={() => onTrack(result.complaint_id)}>{t("success.trackIt")}</button>
      </div>
    </section>
  );
}

export default function ReportTab({ onTrack }) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [ward, setWard] = useState("");
  const [name, setName] = useState("");
  const [wards, setWards] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    publicApi.getWards().then(setWards).catch(() => setWards([]));
  }, []);

  async function submit(e) {
    e.preventDefault();
    if (text.trim().length < 12) {
      setError(t("report.tooShort"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      setResult(
        await publicApi.submit({
          text: text.trim(),
          ward: ward.trim() || "Ward 1",
          citizen_name: name.trim() || "Anonymous Citizen",
          channel: "web",
        })
      );
      setText("");
    } catch (err) {
      setError(t(errorKey(err)));
    } finally {
      setBusy(false);
    }
  }

  async function addVoice(issue) {
    setBusy(true);
    setError("");
    try {
      setResult(await publicApi.support(issue.issue_id, { ward: ward.trim(), citizen_name: name.trim() || "Anonymous Citizen" }));
      setText("");
    } catch (err) {
      setError(t(err?.status === 429 ? "err.already" : errorKey(err)));
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return <Success result={result} onAnother={() => setResult(null)} onTrack={onTrack} />;
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div>
        <p className="text-base text-slate-600 mt-1">{t("report.hint")}</p>
      </div>

      <div>
        <label htmlFor="problem" className="sr-only">{t("report.title")}</label>
        <textarea
          id="problem"
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("report.placeholder")}
          className={`${inputCls} text-lg leading-relaxed`}
          maxLength={2000}
        />
      </div>

      <DuplicateHint text={text} ward={ward} onAddVoice={addVoice} busy={busy} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="area" className="block text-base font-semibold text-slate-800 mb-1.5">{t("report.area")}</label>
          <input
            id="area"
            list="area-options"
            value={ward}
            onChange={(e) => setWard(e.target.value)}
            placeholder={t("report.areaPlaceholder")}
            className={inputCls}
            autoComplete="off"
          />
          <datalist id="area-options">{wards.map((w) => <option key={w} value={w} />)}</datalist>
        </div>
        <div>
          <label htmlFor="name" className="block text-base font-semibold text-slate-800 mb-1.5">{t("report.name")}</label>
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} autoComplete="name" />
        </div>
      </div>

      <ErrorNote message={error} />

      <button type="submit" disabled={busy} className={`${btnPrimary} w-full text-lg`}>
        <Send className="w-5 h-5" aria-hidden="true" />
        {busy ? t("report.sending") : t("report.submit")}
      </button>
    </form>
  );
}
