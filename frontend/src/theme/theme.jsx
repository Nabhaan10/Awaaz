import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const KEY = "polydesk.theme";
const ThemeContext = createContext({ dark: false, toggle: () => {} });

function initial() {
  const fromLink = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("theme") : null;
  if (fromLink === "dark" || fromLink === "light") return fromLink === "dark";
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "dark" || saved === "light") return saved === "dark";
  } catch { /* storage unavailable */ }
  return typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)").matches : false;
}

export function ThemeProvider({ children }) {
  const [dark, setDark] = useState(initial);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  const toggle = useCallback(() => {
    setDark((d) => {
      try { localStorage.setItem(KEY, d ? "light" : "dark"); } catch { /* ignore */ }
      return !d;
    });
  }, []);
  const value = useMemo(() => ({ dark, toggle }), [dark, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
