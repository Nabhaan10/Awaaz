import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { errorKey } from "../api";
import { useAuth } from "../auth/AuthContext";
import { btnPrimary, ErrorNote, inputCls } from "../citizen/shared";
import { useI18n } from "../i18n";
import AnimatedBackground from "./AnimatedBackground";
import RotatingHeadline from "./RotatingHeadline";

const FIELD_FOR = { err: { "err.invalidEmail": "email", "err.emailTaken": "email", "err.weakPassword": "password", "err.invalidName": "name", "err.invalidLogin": "password" } };

/** Log in / Create account. Errors are plain sentences placed under the field they are about. */
export default function AuthPage({ mode }) {
  const { t } = useI18n();
  const { login, register } = useAuth();
  const signup = mode === "signup";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState({ field: "", key: "" });

  async function submit(e) {
    e.preventDefault();
    setError({ field: "", key: "" });
    if (signup && !agree) {
      setError({ field: "agree", key: "err.needAgree" });
      return;
    }
    setBusy(true);
    try {
      if (signup) await register(name, email, password);
      else await login(email, password);
      window.location.hash = "#/history";
    } catch (err) {
      const key = errorKey(err);
      setError({ field: FIELD_FOR.err[key] || "form", key });
    } finally {
      setBusy(false);
    }
  }

  const fieldError = (f) => (error.field === f ? <p role="alert" id={`${f}-error`} className="mt-1.5 text-sm font-medium text-red-700">{t(error.key)}</p> : null);
  const invalid = (f) => (error.field === f ? { "aria-invalid": true, "aria-describedby": `${f}-error` } : {});

  return (
    <div className="flex-1 grid lg:grid-cols-2">
      <section className="relative hidden lg:flex items-center justify-center overflow-hidden border-r border-slate-200 bg-surface">
        <AnimatedBackground />
        <div className="relative px-12 py-20 max-w-xl">
          <RotatingHeadline textKey="auth.panelTitle" label={t("auth.panelTitle")} align="left" sizeClass="text-5xl xl:text-6xl" />
          <p className="mt-8 text-lg text-slate-600 leading-relaxed">{t("auth.panelSub")}</p>
        </div>
      </section>

      <section className="flex items-center justify-center px-4 sm:px-8 py-12 lg:py-20">
        <div className="w-full max-w-md rounded-3xl bg-surface border border-slate-200 p-6 sm:p-8 shadow-2xl shadow-brand-600/10">
          <div role="tablist" className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 mb-7">
            {[["login", "auth.login", "#/login"], ["signup", "auth.createAccount", "#/signup"]].map(([id, key, href]) => (
              <a key={id} href={href} role="tab" aria-selected={mode === id}
                className={`min-h-[44px] inline-flex items-center justify-center rounded-xl text-sm font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 ${mode === id ? "bg-surface text-slate-900 shadow" : "text-slate-500 hover:text-slate-900"}`}>
                {t(key)}
              </a>
            ))}
          </div>

          <h2 className="text-2xl font-bold tracking-tight mb-6">{t(signup ? "auth.signupTitle" : "auth.loginTitle")}</h2>

          <form onSubmit={submit} className="space-y-5" noValidate>
            {signup && (
              <div>
                <label htmlFor="auth-name" className="block text-base font-semibold mb-1.5">{t("auth.name")}</label>
                <input id="auth-name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} autoComplete="name" maxLength={80} {...invalid("name")} />
                {fieldError("name")}
              </div>
            )}
            <div>
              <label htmlFor="auth-email" className="block text-base font-semibold mb-1.5">{t("auth.email")}</label>
              <input id="auth-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} autoComplete="email" inputMode="email" {...invalid("email")} />
              {fieldError("email")}
            </div>
            <div>
              <label htmlFor="auth-password" className="block text-base font-semibold mb-1.5">{t("auth.password")}</label>
              <div className="relative">
                <input id="auth-password" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                  className={`${inputCls} pr-14`} autoComplete={signup ? "new-password" : "current-password"} {...invalid("password")} />
                <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? t("auth.hide") : t("auth.show")}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-11 h-11 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300">
                  {show ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                </button>
              </div>
              {fieldError("password")}
              {signup && error.field !== "password" && <p className="mt-1.5 text-sm text-slate-500">{t("auth.passwordHint")}</p>}
            </div>

            {signup && (
              <div>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 w-5 h-5 accent-brand-600" {...invalid("agree")} />
                  <span className="text-base">{t("auth.agree")}</span>
                </label>
                {fieldError("agree")}
                <p className="mt-2 text-sm text-slate-500 leading-relaxed">{t("auth.privacyNote")}</p>
              </div>
            )}

            {error.field === "form" && <ErrorNote message={t(error.key)} />}

            <button type="submit" disabled={busy} className={`${btnPrimary} w-full text-lg`}>
              {t(signup ? "auth.createAccount" : "auth.login")}
            </button>
          </form>

          <p className="mt-6 text-center">
            <a href="#/report" className="text-sm font-semibold text-slate-500 hover:text-slate-900 hover:underline">{t("auth.continueGuest")}</a>
          </p>
        </div>
      </section>
    </div>
  );
}
