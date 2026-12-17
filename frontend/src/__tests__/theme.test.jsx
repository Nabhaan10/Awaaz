import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { I18nProvider, LANGUAGES, TRANSLATIONS } from "../i18n";
import { ThemeProvider } from "../theme/theme";
import ThemeToggle from "../theme/ThemeToggle";
import RotatingHeadline from "../site/RotatingHeadline";

const wrap = (ui) => render(<ThemeProvider><I18nProvider>{ui}</I18nProvider></ThemeProvider>);

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove("dark");
  window.history.replaceState({}, "", "/");
});

describe("dark mode", () => {
  it("toggles the dark class and remembers the choice", () => {
    wrap(<ThemeToggle />);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /dark mode/i }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("polydesk.theme")).toBe("dark");
    fireEvent.click(screen.getByRole("button", { name: /light mode/i }));
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("a shared ?theme=dark link wins over the saved preference", () => {
    localStorage.setItem("polydesk.theme", "light");
    window.history.replaceState({}, "", "/?theme=dark");
    wrap(<ThemeToggle />);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});

describe("rotating multilingual headline", () => {
  const show = (ui) => wrap(ui);
  const mm = (matches) => vi.fn().mockReturnValue({ matches, addEventListener() {}, removeEventListener() {} });

  it("exposes one stable heading to screen readers, hiding the animated text", () => {
    window.matchMedia = mm(true);
    show(<RotatingHeadline textKey="report.title" label="Report a problem" />);
    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(screen.getByRole("heading").textContent).toBe("Report a problem");
    expect(screen.getByTestId("headline-text").getAttribute("aria-hidden")).toBe("true");
  });

  it("shows the same sentence in every language, one after another", () => {
    vi.useFakeTimers();
    window.matchMedia = mm(false);
    show(<RotatingHeadline textKey="report.title" label="x" intervalMs={1000} />);
    const seen = [];
    for (let i = 0; i < LANGUAGES.length; i += 1) {
      seen.push(screen.getByTestId("headline-text").textContent);
      act(() => { vi.advanceTimersByTime(1000); });
    }
    expect(seen).toEqual(LANGUAGES.map((l) => TRANSLATIONS[l.code]["report.title"]));
    expect(screen.getByTestId("headline-text").textContent).toBe(TRANSLATIONS.en["report.title"]); // wraps around
    vi.useRealTimers();
  });

  it("tags each line with its own language for correct fonts and screen readers", () => {
    window.matchMedia = mm(true);
    show(<RotatingHeadline textKey="report.title" label="x" />);
    expect(screen.getByTestId("headline-text").getAttribute("lang")).toBe("en");
  });

  it("stays still for people who prefer reduced motion, but the dots still switch language", () => {
    vi.useFakeTimers();
    window.matchMedia = mm(true);
    show(<RotatingHeadline textKey="report.title" label="x" />);
    const before = screen.getByTestId("headline-text").textContent;
    act(() => { vi.advanceTimersByTime(20000); });
    expect(screen.getByTestId("headline-text").textContent).toBe(before);
    fireEvent.click(screen.getByRole("button", { name: "தமிழ்" }));
    expect(screen.getByTestId("headline-text").textContent).toBe(TRANSLATIONS.ta["report.title"]);
    vi.useRealTimers();
  });
});
