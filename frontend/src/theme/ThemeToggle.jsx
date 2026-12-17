import React from "react";
import { Moon, Sun } from "lucide-react";
import { useI18n } from "../i18n";
import { useTheme } from "./theme";

export default function ThemeToggle() {
  const { t } = useI18n();
  const { dark, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? t("theme.toLight") : t("theme.toDark")}
      className="w-11 h-11 inline-flex items-center justify-center rounded-full border border-slate-300 text-slate-800 hover:bg-slate-100 transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-300"
    >
      {dark ? <Sun className="w-5 h-5" aria-hidden="true" /> : <Moon className="w-5 h-5" aria-hidden="true" />}
    </button>
  );
}
