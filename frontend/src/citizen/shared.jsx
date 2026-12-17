import React from "react";
import { CheckCircle2, Circle, Wrench } from "lucide-react";
import { useI18n } from "../i18n";

export const btnPrimary =
  "inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 disabled:opacity-60 text-white text-base font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300";
export const btnSecondary =
  "inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-base font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-300";
export const inputCls =
  "w-full min-h-[48px] rounded-xl border-2 border-slate-300 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100";

export function DepartmentName({ id, fallback }) {
  const { t } = useI18n();
  const key = `dept.${id}`;
  const label = t(key);
  return <>{label === key ? fallback : label}</>;
}

const STEPS = ["open", "in_progress", "resolved"];

/** Received -> Work started -> Fixed. Colour is never the only signal (icons + words). */
export function StatusStepper({ status }) {
  const { t } = useI18n();
  const current = Math.max(0, STEPS.indexOf(status));
  return (
    <ol className="flex items-start justify-between gap-2" aria-label={t(`status.${status}`)}>
      {STEPS.map((step, i) => {
        const done = i <= current;
        const Icon = i === 2 ? CheckCircle2 : i === 1 ? Wrench : done ? CheckCircle2 : Circle;
        return (
          <li key={step} className="flex-1 flex flex-col items-center text-center gap-1" aria-current={i === current ? "step" : undefined}>
            <span
              className={`w-11 h-11 rounded-full flex items-center justify-center ${
                done ? "bg-emerald-700 text-white" : "bg-slate-200 text-slate-500"
              }`}
            >
              <Icon className="w-6 h-6" aria-hidden="true" />
            </span>
            <span className={`text-sm ${done ? "font-semibold text-slate-900" : "text-slate-500"}`}>{t(`step.${step}`)}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function ErrorNote({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-red-50 border border-red-200 text-red-800 px-4 py-3 text-base">
      {message}
    </p>
  );
}
