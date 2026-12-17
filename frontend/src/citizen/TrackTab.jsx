import React, { useEffect, useState } from "react";
import { Search, Users } from "lucide-react";
import { publicApi, errorKey } from "../api";
import { useI18n } from "../i18n";
import { btnPrimary, btnSecondary, DepartmentName, ErrorNote, inputCls, StatusStepper } from "./shared";

function formatDate(iso, lang) {
  try {
    return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function TrackTab({ initialId = "" }) {
  const { t, lang } = useI18n();
  const [id, setId] = useState(initialId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState(null);
  const [noted, setNoted] = useState(false);

  async function lookup(value = id) {
    if (!value.trim()) return;
    setBusy(true);
    setError("");
    setInfo(null);
    setNoted(false);
    try {
      setInfo(await publicApi.track(value));
    } catch (err) {
      setError(t(err?.status === 404 ? "track.notFound" : errorKey(err)));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (initialId) lookup(initialId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialId]);

  async function notFixed() {
    setBusy(true);
    try {
      await publicApi.support(info.issue_id, {});
      setNoted(true);
      setInfo(await publicApi.track(info.complaint_id));
    } catch (err) {
      setError(t(err?.status === 429 ? "err.already" : errorKey(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-bold text-slate-900">{t("track.title")}</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          lookup();
        }}
        className="space-y-3"
      >
        <label htmlFor="cid" className="block text-base font-semibold text-slate-800">{t("track.label")}</label>
        <input
          id="cid"
          value={id}
          onChange={(e) => setId(e.target.value)}
          placeholder={t("track.placeholder")}
          className={`${inputCls} font-mono text-lg uppercase`}
          autoCapitalize="characters"
          autoComplete="off"
        />
        <button type="submit" disabled={busy} className={btnPrimary}>
          <Search className="w-5 h-5" aria-hidden="true" /> {t("track.button")}
        </button>
      </form>

      <ErrorNote message={error} />

      {info && (
        <section className="rounded-2xl bg-surface border-2 border-slate-200 p-5 space-y-5" aria-live="polite" data-testid="track-result">
          <p className="text-xl font-bold text-slate-900"><DepartmentName id={info.department_id} fallback={info.department_name} /></p>
          <StatusStepper status={info.status} />
          <p className="text-lg text-slate-800">{t(`status.${info.status}`)}</p>
          <p className="inline-flex items-center gap-2 text-base text-slate-700">
            <Users className="w-5 h-5" aria-hidden="true" /> {t("track.people", { n: info.people_affected })}
          </p>
          <p className="text-sm text-slate-500">{t("track.updated", { date: formatDate(info.updated_at, lang) })}</p>
          {info.status === "resolved" && !noted && (
            <button type="button" className={btnSecondary} disabled={busy} onClick={notFixed}>{t("track.notFixed")}</button>
          )}
          {noted && <p className="text-base font-semibold text-brand-900">{t("track.notFixedDone")}</p>}
        </section>
      )}
    </div>
  );
}
