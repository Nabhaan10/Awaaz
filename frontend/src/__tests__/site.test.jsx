import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { ApiError, authApi, authSession, errorKey, publicApi } from "../api";
import { AuthProvider } from "../auth/AuthContext";
import { I18nProvider, TRANSLATION_KEYS } from "../i18n";
import AuthPage from "../site/AuthPage";
import HistoryPage from "../site/HistoryPage";
import Landing from "../site/Landing";
import SiteApp from "../site/SiteApp";
import { ThemeProvider } from "../theme/theme";

const wrap = (ui) => render(<ThemeProvider><I18nProvider><AuthProvider>{ui}</AuthProvider></I18nProvider></ThemeProvider>);
const USER = { id: "USR-1", name: "Asha Sharma", email: "asha@example.com" };
const ITEM = {
  complaint_id: "CMP-8F2A1C", text: "मुख्य सड़क पर स्ट्रीट लाइट तीन दिनों से बंद है", detected_language: "hi", ward: "Ward 12",
  department_id: "streetlights_electricity", department_name: "Streetlights & Electricity", status: "in_progress",
  submitted_at: "2026-12-10T07:00:00Z", updated_at: "2026-12-11T07:00:00Z", issue_id: "CLU-1", issue_title: "Streetlights off",
  people_affected: 12, joined_existing: true, kind: "report",
};
const HISTORY = { summary: { total: 3, open: 1, in_progress: 1, resolved: 1 }, matched: 1, items: [ITEM] };

beforeEach(() => {
  localStorage.clear();
  window.location.hash = "";
  vi.spyOn(publicApi, "getStats").mockResolvedValue({ total_complaints: 54, total_clusters: 19, duplicates_avoided: 35 });
  vi.spyOn(publicApi, "getWards").mockResolvedValue([]);
  vi.spyOn(publicApi, "getIssues").mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("landing page", () => {
  it("has the animated background, rotating headline, CTAs, and Param 2 proof strip", async () => {
    wrap(<Landing />);
    expect(screen.getByTestId("animated-bg").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByTestId("rotating-headline")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Report a problem/ }).getAttribute("href")).toBe("#/report");
    expect(screen.getByRole("link", { name: "Track my complaint" }).getAttribute("href")).toBe("#/track");
    expect(screen.getByTestId("param2-proof-strip").textContent).toContain("Param 2 Embedding");
    expect(await screen.findByText(/54 Reports → 19 Unique Issues Merged/)).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("shows problems near you only when there are some", async () => {
    publicApi.getIssues.mockResolvedValue([{ issue_id: "CLU-1", title: "Water pipe burst", department_id: "water_supply", department_name: "Water Supply", status: "open", people_affected: 4, wards: ["Ward 4"], updated_at: "x" }]);
    wrap(<Landing />);
    expect(await screen.findByTestId("teaser-card")).toBeTruthy();
  });
});

describe("navbar", () => {
  it("offers log in, sign up, compact globe language dropdown, and Officer Desk link", () => {
    wrap(<SiteApp tab="nearby" />);
    expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href")).toBe("#/login");
    expect(screen.getByRole("link", { name: "Sign up" }).getAttribute("href")).toBe("#/signup");
    expect(screen.getAllByRole("link", { name: /Officer Desk/ })[0].getAttribute("href")).toBe("#/officer");
    expect(screen.getByLabelText("Language").textContent).toContain("English");
    expect(screen.getAllByRole("link", { name: /Near you/ })[0].getAttribute("aria-current")).toBe("page");
  });

  it("shows the signed-in citizen and a log out button instead", async () => {
    authSession.set("tok");
    vi.spyOn(authApi, "me").mockResolvedValue(USER);
    wrap(<SiteApp tab="home" />);
    expect(await screen.findByText("Log out")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Sign up" })).toBeNull();
    expect(screen.getByText("AS")).toBeTruthy();
  });

  it("drops an expired saved session quietly", async () => {
    authSession.set("stale");
    vi.spyOn(authApi, "me").mockRejectedValue(new ApiError("login_required", 401));
    wrap(<SiteApp tab="home" />);
    await waitFor(() => expect(authSession.get()).toBe(""));
    expect(screen.getByRole("link", { name: "Log in" })).toBeTruthy();
  });
});

describe("log in", () => {
  it("signs in, remembers the session and opens the history", async () => {
    vi.spyOn(authApi, "login").mockResolvedValue({ token: "tok-123", user: USER });
    wrap(<AuthPage mode="login" />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "monsoon2024" } });
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    await waitFor(() => expect(window.location.hash).toBe("#/history"));
    expect(authApi.login).toHaveBeenCalledWith({ email: "asha@example.com", password: "monsoon2024" });
    expect(authSession.get()).toBe("tok-123");
  });

  it("puts a wrong-password sentence under the password field, in plain words", async () => {
    vi.spyOn(authApi, "login").mockRejectedValue(new ApiError("invalid_credentials", 401));
    wrap(<AuthPage mode="login" />);
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("That email or password is not correct.");
    expect(screen.getByLabelText("Password").getAttribute("aria-invalid")).toBe("true");
    expect(authSession.get()).toBe("");
  });

  it("lets people hide and show the password, and carry on without an account", () => {
    wrap(<AuthPage mode="login" />);
    const pw = screen.getByLabelText("Password");
    expect(pw.type).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(pw.type).toBe("text");
    expect(screen.getByRole("link", { name: "Continue without an account" }).getAttribute("href")).toBe("#/report");
  });
});

describe("create account", () => {
  it("asks for the privacy tick before sending anything", async () => {
    const register = vi.spyOn(authApi, "register");
    wrap(<AuthPage mode="signup" />);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Please tick the box to continue.");
    expect(register).not.toHaveBeenCalled();
  });

  it("registers and shows e-mail problems under the e-mail field", async () => {
    vi.spyOn(authApi, "register").mockRejectedValueOnce(new ApiError("email_taken", 409)).mockResolvedValueOnce({ token: "t", user: USER });
    wrap(<AuthPage mode="signup" />);
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Asha Sharma" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "monsoon2024" } });
    fireEvent.click(screen.getByLabelText("I agree to the privacy note below."));
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/already exists/);
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(window.location.hash).toBe("#/history"));
  });
});

describe("history", () => {
  it("asks visitors to log in instead of showing anything", () => {
    const history = vi.spyOn(authApi, "history");
    wrap(<HistoryPage />);
    expect(screen.getByText("Log in to see your complaints.")).toBeTruthy();
    expect(history).not.toHaveBeenCalled();
  });

  it("lists the citizen's own complaints with progress, counts and a track link", async () => {
    authSession.set("tok");
    vi.spyOn(authApi, "me").mockResolvedValue(USER);
    vi.spyOn(authApi, "history").mockResolvedValue(HISTORY);
    wrap(<HistoryPage />);
    const card = await screen.findByTestId("history-item");
    expect(card.textContent).toContain("CMP-8F2A1C");
    expect(card.textContent).toContain(ITEM.text);
    expect(card.textContent).toContain("12 people affected");
    expect(card.textContent).toContain("Joined an existing report");
    expect(card.querySelector("[lang='hi']")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Track" }).getAttribute("href")).toBe("#/track/CMP-8F2A1C");
    expect(screen.getByTestId("summary").textContent).toContain("3");
  });

  it("filters by status and searches, asking the server each time", async () => {
    authSession.set("tok");
    vi.spyOn(authApi, "me").mockResolvedValue(USER);
    const history = vi.spyOn(authApi, "history").mockResolvedValue(HISTORY);
    wrap(<HistoryPage />);
    await screen.findByTestId("history-item");
    fireEvent.click(screen.getByRole("button", { name: "Fixed" }));
    await waitFor(() => expect(history).toHaveBeenLastCalledWith({ status: "resolved", q: "" }));
    fireEvent.change(screen.getByLabelText("Search my complaints"), { target: { value: " pothole " } });
    await waitFor(() => expect(history).toHaveBeenLastCalledWith({ status: "resolved", q: "pothole" }));
  });

  it("says plainly when nothing has been reported yet", async () => {
    authSession.set("tok");
    vi.spyOn(authApi, "me").mockResolvedValue(USER);
    vi.spyOn(authApi, "history").mockResolvedValue({ summary: { total: 0, open: 0, in_progress: 0, resolved: 0 }, matched: 0, items: [] });
    wrap(<HistoryPage />);
    expect((await screen.findByTestId("history-empty")).textContent).toBe("You have not reported anything yet.");
  });

  it("deleting the account needs the password and signs out", async () => {
    authSession.set("tok");
    vi.spyOn(authApi, "me").mockResolvedValue(USER);
    vi.spyOn(authApi, "history").mockResolvedValue(HISTORY);
    const del = vi.spyOn(authApi, "deleteAccount").mockResolvedValue(null);
    vi.spyOn(authApi, "logout").mockResolvedValue(null);
    wrap(<HistoryPage />);
    await screen.findByTestId("history-item");
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "monsoon2024" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    await waitFor(() => expect(del).toHaveBeenCalledWith("monsoon2024"));
    await waitFor(() => expect(authSession.get()).toBe(""));
  });
});

describe("session token on requests", () => {
  it("is sent as a Bearer header once signed in, and never when signed out", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
    await publicApi.getDepartments();
    expect(fetchSpy.mock.calls[0][1].headers.Authorization).toBeUndefined();
    authSession.set("abc");
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
    await publicApi.getDepartments();
    expect(fetchSpy.mock.calls[1][1].headers.Authorization).toBe("Bearer abc");
  });

  it("maps account errors to plain translation keys", () => {
    expect(errorKey(new ApiError("invalid_credentials", 401))).toBe("err.invalidLogin");
    expect(errorKey(new ApiError("email_taken", 409))).toBe("err.emailTaken");
    expect(errorKey(new ApiError("weak_password", 400))).toBe("err.weakPassword");
    expect(errorKey(new ApiError("login_required", 401))).toBe("err.loginRequired");
  });

  it("every new string exists (the language test above checks all five)", () => {
    for (const k of ["auth.login", "history.title", "hero.sub", "err.invalidLogin", "report.loginTip"]) expect(TRANSLATION_KEYS).toContain(k);
  });
});
