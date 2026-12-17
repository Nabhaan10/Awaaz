import React, { useEffect, useRef, useState } from "react";
import { Users } from "lucide-react";
import { publicApi, errorKey } from "../api";
import { useI18n } from "../i18n";
import { btnPrimary, btnSecondary } from "./shared";

const MIN_CHARS = 12;
const DEBOUNCE_MS = 1200;

/** "This may already be reported": quiet unless there is a real match; never shows scores. */
export default function DuplicateHint({ text, ward, onAddVoice, busy }) {
  const { t } = useI18n();
  const [state, setState] = useState({ loading: false, issue: null, dismissedFor: "" });
  const seq = useRef(0);

  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed.length < MIN_CHARS) {
      setState((s) => (s.issue || s.loading ? { ...s, issue: null, loading: false } : s));
      return undefined;
    }
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      setState((s) => ({ ...s, loading: true }));
      try {
        const res = await publicApi.preview({ text: trimmed, ward: ward.trim() || "Ward 1" });
        if (mine === seq.current) setState((s) => ({ ...s, loading: false, issue: res.similar_issues[0] || null }));
      } catch {
        // The hint is a nicety: if it fails the citizen can still submit normally.
        if (mine === seq.current) setState((s) => ({ ...s, loading: false, issue: null }));
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, ward]);

  const { loading, issue, dismissedFor } = state;
  if (loading && !issue) {
    return <p className="text-sm text-slate-500" data-testid="hint-checking">{t("shield.checking")}</p>;
  }
  if (!issue || dismissedFor === issue.issue_id + text.trim()) return null;

  return (
    <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 space-y-3" data-testid="duplicate-hint" aria-live="polite">
      <h3 className="text-lg font-bold text-amber-900">{t("shield.found")}</h3>
      <p className="text-base text-slate-900">“{issue.title}”</p>
      <p className="inline-flex items-center gap-2 text-base font-semibold text-slate-800">
        <Users className="w-5 h-5" aria-hidden="true" /> {t("shield.people", { n: issue.people_affected })}
      </p>
      <div className="flex flex-col sm:flex-row gap-3">
        <button type="button" className={btnPrimary} disabled={busy} onClick={() => onAddVoice(issue)}>
          {t("shield.addVoice")}
        </button>
        <button
          type="button"
          className={btnSecondary}
          onClick={() => setState((s) => ({ ...s, dismissedFor: issue.issue_id + text.trim() }))}
        >
          {t("shield.different")}
        </button>
      </div>
    </section>
  );
}

export { errorKey };
