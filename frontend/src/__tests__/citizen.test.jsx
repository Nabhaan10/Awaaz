import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, errorKey, publicApi } from "../api";
import { parseRoute } from "../App";
import SiteApp from "../site/SiteApp";
import DuplicateHint from "../citizen/DuplicateHint";
import NearbyTab from "../citizen/NearbyTab";
import ReportTab from "../citizen/ReportTab";
import TrackTab from "../citizen/TrackTab";
import { I18nProvider, LANGUAGES, pickInitialLanguage, TRANSLATIONS, TRANSLATION_KEYS, translate } from "../i18n";

const JARGON = /cosine|threshold|embedding|param ?2|model|centroid|cluster|similarity|score|vector|bharatgen|\bapi\b|latency|token/i;
const wrap = (ui) => render(<I18nProvider>{ui}</I18nProvider>);

const SIMILAR = { issue_id: "CLU-AAA111", title: "Big pothole near school gate", department_id: "roads_potholes", department_name: "Roads & Potholes", status: "open", people_affected: 6, wards: ["Ward 12"], updated_at: "2026-12-17T07:00:00Z" };
const SUBMITTED = { complaint_id: "CMP-1A2B3C", department_id: "roads_potholes", department_name: "Roads & Potholes", detected_language: "en", already_reported: false, people_affected: 1, issue_id: "CLU-AAA111", issue_title: "x", status: "open", routing_confidence: 0.92 };

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(publicApi, "getStats").mockResolvedValue({ total_complaints: 54, total_clusters: 19, duplicates_avoided: 35 });
  vi.spyOn(publicApi, "getWards").mockResolvedValue(["Ward 12"]);
  vi.spyOn(publicApi, "getIssues").mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("languages", () => {
  it("covers English, Hindi, Marathi, Tamil and Malayalam", () => {
    expect(LANGUAGES.map((l) => l.code)).toEqual(["en", "hi", "mr", "ta", "ml"]);
  });

  it.each(LANGUAGES.map((l) => l.code))("%s has every key, non-empty, with the same placeholders as English", (code) => {
    const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
    for (const key of TRANSLATION_KEYS) {
      const value = TRANSLATIONS[code][key];
      expect(value, `${code}:${key}`).toBeTruthy();
      expect(ph(value), `${code}:${key} placeholders`).toBe(ph(TRANSLATIONS.en[key]));
    }
    expect(Object.keys(TRANSLATIONS[code]).sort()).toEqual([...TRANSLATION_KEYS].sort());
  });

  it("never uses technical vocabulary in citizen form/navigation strings", () => {
    for (const code of Object.keys(TRANSLATIONS)) {
      for (const [key, value] of Object.entries(TRANSLATIONS[code])) {
        if (key === "hero.proofBadge") continue;
        expect(value, `${code}:${key}`).not.toMatch(JARGON);
      }
    }
  });

  it("picks stored language, then browser language, then English", () => {
    expect(pickInitialLanguage("ta", ["hi"])).toBe("ta");
    expect(pickInitialLanguage(null, ["fr-FR", "mr-IN"])).toBe("mr");
    expect(pickInitialLanguage("xx", ["de"])).toBe("en");
  });

  it("fills placeholders and falls back to the key for unknown strings", () => {
    expect(translate("en", "shield.people", { n: 6 })).toBe("6 people have reported it");
    expect(translate("hi", "no.such.key")).toBe("no.such.key");
  });
});

describe("routing", () => {
  it("parses citizen, track, officer and internal routes", () => {
    expect(parseRoute("")).toMatchObject({ name: "citizen", tab: "home" });
    expect(parseRoute("#/report")).toMatchObject({ name: "citizen", tab: "report" });
    expect(parseRoute("#/login")).toMatchObject({ name: "citizen", tab: "login" });
    expect(parseRoute("#/signup")).toMatchObject({ name: "citizen", tab: "signup" });
    expect(parseRoute("#/history")).toMatchObject({ name: "citizen", tab: "history" });
    expect(parseRoute("#/track")).toEqual({ name: "citizen", tab: "track", trackId: "" });
    expect(parseRoute("#/track/cmp-1a2b3c")).toEqual({ name: "citizen", tab: "track", trackId: "CMP-1A2B3C" });
    expect(parseRoute("#/track/<script>")).toMatchObject({ name: "citizen", tab: "home" });
    expect(parseRoute("#/nearby")).toMatchObject({ name: "citizen", tab: "nearby" });
    expect(parseRoute("#/officer")).toEqual({ name: "officer" });
    expect(parseRoute("#/internal")).toEqual({ name: "internal" });
  });
});

describe("error messages", () => {
  it("maps failures to plain translation keys", () => {
    expect(errorKey(new ApiError("network", 0))).toBe("err.network");
    expect(errorKey(new ApiError("too_many_requests", 429))).toBe("err.rate");
    expect(errorKey(new ApiError("service_busy", 503))).toBe("err.busy");
    expect(errorKey(new Error("boom"))).toBe("err.generic");
  });
});

describe("DuplicateHint", () => {
  beforeEach(() => vi.useFakeTimers());

  it("stays silent for short text and makes no request", () => {
    const spy = vi.spyOn(publicApi, "preview");
    wrap(<DuplicateHint text="pothole" ward="" onAddVoice={vi.fn()} />);
    act(() => vi.advanceTimersByTime(5000));
    expect(spy).not.toHaveBeenCalled();
    expect(screen.queryByTestId("duplicate-hint")).toBeNull();
  });

  it("debounces typing, then offers to add the citizen's voice without any scores", async () => {
    const spy = vi.spyOn(publicApi, "preview").mockResolvedValue({ department_name: "Roads", already_reported: true, similar_issues: [SIMILAR] });
    const onAdd = vi.fn();
    const { rerender } = render(<I18nProvider><DuplicateHint text="big pothole near the school" ward="" onAddVoice={onAdd} /></I18nProvider>);
    rerender(<I18nProvider><DuplicateHint text="big pothole near the school gate" ward="" onAddVoice={onAdd} /></I18nProvider>);
    await act(async () => { await vi.advanceTimersByTimeAsync(1400); });
    expect(spy).toHaveBeenCalledTimes(1);
    const box = screen.getByTestId("duplicate-hint");
    expect(box.textContent).toContain("6 people have reported it");
    expect(box.textContent).not.toMatch(JARGON);
    fireEvent.click(screen.getByText("Yes, it is the same. Add my voice"));
    expect(onAdd).toHaveBeenCalledWith(SIMILAR);
    fireEvent.click(screen.getByText("No, it is different"));
    expect(screen.queryByTestId("duplicate-hint")).toBeNull();
  });

  it("shows nothing when the check fails, and no error either", async () => {
    vi.spyOn(publicApi, "preview").mockRejectedValue(new ApiError("service_busy", 503));
    wrap(<DuplicateHint text="a completely new kind of problem" ward="" onAddVoice={vi.fn()} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(1400); });
    expect(screen.queryByTestId("duplicate-hint")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("ReportTab", () => {
  it("asks for more detail instead of sending a tiny complaint", async () => {
    const submit = vi.spyOn(publicApi, "submit");
    wrap(<ReportTab onTrack={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Tell us what is wrong"), { target: { value: "bad" } });
    fireEvent.click(screen.getByText("Send complaint"));
    expect((await screen.findByRole("alert")).textContent).toContain("write a little more");
    expect(submit).not.toHaveBeenCalled();
  });

  it("submits, then shows the complaint number, department confidence, and next steps", async () => {
    vi.spyOn(publicApi, "submit").mockResolvedValue(SUBMITTED);
    wrap(<ReportTab onTrack={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Tell us what is wrong"), { target: { value: "Big pothole near the school gate on Station Road" } });
    fireEvent.change(screen.getByLabelText("Your area or ward"), { target: { value: "Ward 12" } });
    fireEvent.click(screen.getByText("Send complaint"));
    expect((await screen.findByTestId("complaint-number")).textContent).toBe("CMP-1A2B3C");
    const page = screen.getByTestId("success").textContent;
    expect(page).toContain("Sent to: Roads & Potholes");
    expect(screen.getByTestId("routing-confidence-badge").textContent).toBe("92% match");
    const sent = publicApi.submit.mock.calls[0][0];
    expect(Object.keys(sent).sort()).toEqual(["channel", "citizen_name", "text", "ward"]); // no tuning knobs
    expect(sent.ward).toBe("Ward 12");
  });

  it("shows a friendly message when the service is busy and keeps what was typed", async () => {
    vi.spyOn(publicApi, "submit").mockRejectedValue(new ApiError("service_busy", 503));
    wrap(<ReportTab onTrack={vi.fn()} />);
    const box = screen.getByLabelText("Tell us what is wrong");
    fireEvent.change(box, { target: { value: "Streetlight is broken near my house" } });
    fireEvent.click(screen.getByText("Send complaint"));
    expect((await screen.findByRole("alert")).textContent).toBe("We are very busy right now. Please try again in a minute.");
    expect(box.value).toBe("Streetlight is broken near my house");
  });

  it("joining an existing issue shows merged report count in your area", async () => {
    vi.spyOn(publicApi, "submit").mockResolvedValue({ ...SUBMITTED, already_reported: true, people_affected: 7 });
    wrap(<ReportTab onTrack={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Tell us what is wrong"), { target: { value: "Big pothole near the school gate" } });
    fireEvent.click(screen.getByText("Send complaint"));
    const page = (await screen.findByTestId("success")).textContent;
    expect(screen.getByTestId("merged-note").textContent).toBe("Merged with 6 similar reports in your area");
    expect(page).toContain("7 people have reported this problem");
  });
});

describe("whole citizen app", () => {
  it("switches the whole interface to Hindi via the globe dropdown and remembers it", () => {
    wrap(<SiteApp tab="home" />);
    fireEvent.click(screen.getByRole("button", { name: "Language" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /हिन्दी/ }));
    expect(screen.getAllByText("समस्या बताएं").length).toBeGreaterThan(0);
    expect(document.documentElement.lang).toBe("hi");
    expect(localStorage.getItem("awaaz.lang")).toBe("hi");
  });

  it("shows the Param 2 proof strip on the home screen", async () => {
    wrap(<SiteApp tab="home" />);
    const strip = screen.getByTestId("param2-proof-strip");
    expect(strip.textContent).toContain("Powered by Param 2 Embedding");
    expect(strip.textContent).toContain("Zero LLMs");
    expect(await screen.findByText(/54 Reports → 19 Unique Issues Merged/)).toBeTruthy();
  });
});

describe("TrackTab", () => {
  const INFO = { complaint_id: "CMP-1A2B3C", status: "in_progress", department_id: "water_supply", department_name: "Water Supply", submitted_at: "2026-12-17T07:00:00Z", updated_at: "2026-12-17T08:00:00Z", people_affected: 4, issue_id: "CLU-1", issue_title: "x" };

  it("shows progress for a valid number", async () => {
    vi.spyOn(publicApi, "track").mockResolvedValue(INFO);
    wrap(<TrackTab />);
    fireEvent.change(screen.getByLabelText("Complaint number"), { target: { value: "cmp-1a2b3c" } });
    fireEvent.click(screen.getByText("Check status"));
    const box = await screen.findByTestId("track-result");
    expect(box.textContent).toContain("Work on this problem has started.");
    expect(box.textContent).toContain("4 people have reported this problem");
  });

  it("says plainly when the number is unknown", async () => {
    vi.spyOn(publicApi, "track").mockRejectedValue(new ApiError("not_found", 404));
    wrap(<TrackTab />);
    fireEvent.change(screen.getByLabelText("Complaint number"), { target: { value: "CMP-NOPE" } });
    fireEvent.click(screen.getByText("Check status"));
    expect((await screen.findByRole("alert")).textContent).toContain("could not find that number");
  });

  it("lets a citizen say a 'fixed' problem is not fixed", async () => {
    const fixed = { ...INFO, status: "resolved" };
    vi.spyOn(publicApi, "track").mockResolvedValueOnce(fixed).mockResolvedValueOnce({ ...fixed, status: "open" });
    const support = vi.spyOn(publicApi, "support").mockResolvedValue({});
    wrap(<TrackTab initialId="CMP-1A2B3C" />);
    fireEvent.click(await screen.findByText("Still not fixed? Tell us"));
    await waitFor(() => expect(support).toHaveBeenCalledWith("CLU-1", {}));
    expect(await screen.findByText(/problem is still there/)).toBeTruthy();
  });
});

describe("NearbyTab", () => {
  it("lists issues and adds the citizen's voice once", async () => {
    vi.spyOn(publicApi, "getIssues").mockResolvedValue([SIMILAR]);
    const support = vi.spyOn(publicApi, "support").mockResolvedValue({ ...SUBMITTED, people_affected: 7 });
    wrap(<NearbyTab />);
    expect(await screen.findByText("Big pothole near school gate")).toBeTruthy();
    fireEvent.click(screen.getByText("I am affected too"));
    await waitFor(() => expect(support).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("7 people affected")).toBeTruthy();
    expect(screen.getByText("Added. Thank you").closest("button").disabled).toBe(true);
  });

  it("filters by area", async () => {
    const get = vi.spyOn(publicApi, "getIssues").mockResolvedValue([]);
    wrap(<NearbyTab />);
    await screen.findByText("Nothing has been reported here yet.");
    fireEvent.change(screen.getByLabelText("Your area"), { target: { value: "Ward 12" } });
    await waitFor(() => expect(get).toHaveBeenLastCalledWith({ ward: "Ward 12", limit: 30 }));
  });
});
