import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, api, officerSession } from "../api";
import AreasTab from "../officer/AreasTab";
import CheckTab from "../officer/CheckTab";
import ImportTab from "../officer/ImportTab";
import IssuesTab from "../officer/IssuesTab";
import { OfficerLogin } from "../officer/OfficerApp";
import SearchTab from "../officer/SearchTab";
import { ThemeProvider } from "../theme/theme";

const JARGON = /cosine|threshold|embedding|param ?2|model call|centroid|cluster|similarity|score|vector|bharatgen|latency|token|cohesion/i;
const DEPTS = [{ id: "d1", short_name: "Water" }, { id: "d2", short_name: "Roads" }];
const CLUSTER = {
  cluster_id: "CLU-1", canonical_title: "Pothole near market", department_id: "d2", department_name: "Roads", priority: "Critical",
  citizens_affected: 9, languages_present: ["en", "hi"], wards_affected: ["Ward 12"], avg_similarity: 0.91, status: "open",
  complaints: [{ id: "CMP-1", text: "Pothole near market", citizen_name: "Asha", ward: "Ward 12", department_id: "d2", detected_language: "en", duplicate_similarity: 0.89 }],
};

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("officer sign-in", () => {
  it("rejects a wrong key and does not keep it", async () => {
    vi.spyOn(api, "checkOfficerKey").mockRejectedValue(new ApiError("officer_key_invalid", 401));
    render(<OfficerLogin onLoggedIn={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Access key"), { target: { value: "wrong" } });
    fireEvent.click(screen.getByText("Sign in"));
    expect((await screen.findByRole("alert")).textContent).toContain("not correct");
    expect(officerSession.get()).toBe("");
  });

  it("keeps a good key for this tab only (sessionStorage)", async () => {
    vi.spyOn(api, "checkOfficerKey").mockResolvedValue({ ok: true });
    const done = vi.fn();
    render(<OfficerLogin onLoggedIn={done} />);
    fireEvent.change(screen.getByLabelText("Access key"), { target: { value: "good" } });
    fireEvent.click(screen.getByText("Sign in"));
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(sessionStorage.getItem("awaaz.officerKey")).toBe("good");
    expect(localStorage.getItem("awaaz.officerKey")).toBeNull();
  });

  it("explains when officer access was never configured", async () => {
    vi.spyOn(api, "checkOfficerKey").mockRejectedValue(new ApiError("officer_access_not_configured", 503));
    render(<OfficerLogin onLoggedIn={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Access key"), { target: { value: "x" } });
    fireEvent.click(screen.getByText("Sign in"));
    expect((await screen.findByRole("alert")).textContent).toContain("has not been set up");
  });

  it("fills demo officer credentials and logs in cleanly", async () => {
    vi.spyOn(api, "demoLogin").mockResolvedValue({ officer_key: "demo-k" });
    vi.spyOn(api, "checkOfficerKey").mockResolvedValue({ ok: true });
    const done = vi.fn();
    render(<OfficerLogin onLoggedIn={done} />);
    fireEvent.click(screen.getByRole("button", { name: /Fill Demo Officer Credentials/i }));
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(officerSession.get()).toBe("demo-k");
  });
});

describe("officer screens use plain language", () => {
  it("issues list: urgent label, people counts, and expanded language + similarity badges", () => {
    render(<IssuesTab clusters={[CLUSTER]} departments={DEPTS} onDataChanged={vi.fn()} />);
    const text = document.body.textContent;
    expect(text).toContain("Urgent");
    expect(text).toContain("9 people");
    expect(text).not.toMatch(JARGON);
    fireEvent.click(screen.getByText(/1 reports/));
    expect(document.body.textContent).toContain("89% match");
    expect(document.body.textContent).toContain("EN");
  });

  it("changing status and department go through the API then refresh", async () => {
    const status = vi.spyOn(api, "updateClusterStatus").mockResolvedValue({});
    const dept = vi.spyOn(api, "correctDepartment").mockResolvedValue({});
    const refresh = vi.fn();
    render(<IssuesTab clusters={[CLUSTER]} departments={DEPTS} onDataChanged={refresh} />);
    fireEvent.change(screen.getByLabelText("Status of CLU-1"), { target: { value: "in_progress" } });
    await waitFor(() => expect(status).toHaveBeenCalledWith("CLU-1", "in_progress"));
    fireEvent.click(screen.getByText(/1 reports/));
    fireEvent.change(screen.getByLabelText("Department for CMP-1"), { target: { value: "d1" } });
    await waitFor(() => expect(dept).toHaveBeenCalledWith("CMP-1", "d1"));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("'needs your check' lets an officer confirm a department", async () => {
    const dept = vi.spyOn(api, "correctDepartment").mockResolvedValue({});
    const queue = { total: 1, items: [{ id: "CMP-9", text: "Something unclear", ward: "Ward 1", department_id: "d1", department_name: "Water" }] };
    render(<CheckTab queue={queue} departments={DEPTS} onDataChanged={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Department for CMP-9"), { target: { value: "d2" } });
    await waitFor(() => expect(dept).toHaveBeenCalledWith("CMP-9", "d2"));
    expect((await screen.findByTestId("check-done")).textContent).toContain("1 confirmed");
    expect(document.body.textContent).not.toMatch(JARGON);
  });

  it("search shows words, not similarity numbers", async () => {
    vi.spyOn(api, "searchComplaints").mockResolvedValue({ results: [{ similarity: 0.83, cluster_citizens_affected: 3, complaint: { id: "CMP-2", text: "पानी की पाइप फटी", department_name: "Water", ward: "Ward 4", detected_language: "hi" } }] });
    render(<SearchTab departments={DEPTS} />);
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "water pipe burst" } });
    fireEvent.click(screen.getByText("Search", { selector: "button" }));
    const hit = await screen.findByTestId("search-hit");
    expect(hit.textContent).toContain("Very close match");
    expect(hit.textContent).not.toContain("0.83");
    expect(hit.textContent).not.toMatch(JARGON);
  });

  it("areas view hides jargon and handles dark-mode zero cells + overflow scrolling", () => {
    localStorage.setItem("awaaz.theme", "dark");
    const insights = {
      duplicates_avoided: 12,
      ward_department: { rows: ["Ward 1"], columns: ["Water", "Safety & Parks"], values: [[3, 0]] },
      language_department: { rows: ["HI"], columns: ["Water", "Safety & Parks"], values: [[3, 0]] },
      hotspots: [{ ward: "Ward 1", complaints: 3, top_department: "Water", top_department_share: 1 }],
      cohesion_alerts: [{ cluster_id: "CLU-7", weakest_text: "Odd one out", weakest_similarity: 0.5 }],
    };
    const { container } = render(<ThemeProvider><AreasTab insights={insights} /></ThemeProvider>);
    expect(document.body.textContent).toContain("12 repeat reports were combined");
    expect(document.body.textContent).not.toMatch(JARGON);
    const zeroCells = container.querySelectorAll("td");
    const zeroCell = Array.from(zeroCells).find((td) => td.textContent === "0");
    expect(zeroCell).toBeTruthy();
    expect(zeroCell.style.background).toContain("rgba(255, 255, 255, 0.04)");
    expect(container.querySelector(".overflow-x-auto")).toBeTruthy();
    localStorage.clear();
  });

  it("import reports results simply", async () => {
    vi.spyOn(api, "bulkImport").mockResolvedValue({ imported: 2, merged: 1, new_clusters: 1, needs_review: 0 });
    render(<ImportTab onDataChanged={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Complaints, one per line"), { target: { value: "Pothole on MG Road\n\nab\nGarbage not collected" } });
    fireEvent.click(screen.getByText("Import 2 complaints"));
    expect((await screen.findByTestId("import-result")).textContent).toContain("Imported 2 complaints");
    expect(api.bulkImport.mock.calls[0][0].items.map((i) => i.text)).toEqual(["Pothole on MG Road", "Garbage not collected"]);
  });
});
