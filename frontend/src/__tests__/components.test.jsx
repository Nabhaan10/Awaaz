import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../api";
import DuplicateShield from "../components/DuplicateShield";
import Insights from "../components/Insights";

const PREVIEW_MERGE = {
  department_name: "Roads & Potholes",
  routing_confidence: 0.79,
  needs_review: false,
  would_merge: true,
  dedup_threshold_used: 0.78,
  nearby_clusters: [
    { cluster_id: "CLU-AAA", canonical_title: "Potholes near Gandhi Market", priority: "High", citizens_affected: 6, similarity: 0.879, would_merge: true },
  ],
};

const DEPTS = [
  { id: "d1", short_name: "Water" },
  { id: "d2", short_name: "Roads" },
];

const INSIGHTS = {
  duplicates_avoided: 41,
  officer_corrections: 2,
  ward_department: { rows: ["Ward 12"], columns: ["Water", "Roads"], values: [[1, 7]] },
  language_department: { rows: ["HI"], columns: ["Water", "Roads"], values: [[0, 3]] },
  hotspots: [{ ward: "Ward 12", complaints: 8, top_department: "Roads", top_department_share: 0.875 }],
  cross_lingual_highlights: [{ cluster_id: "CLU-AAA", canonical_title: "Potholes", languages_present: ["en", "hi"], citizens_affected: 6 }],
  cohesion_alerts: [],
  review_queue_size: 1,
};

const QUEUE = {
  threshold: 0.28,
  total: 1,
  items: [{ id: "CMP-1", text: "Something unclear", department_id: "d1", department_name: "Water", routing_confidence: 0.2 }],
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("DuplicateShield", () => {
  beforeEach(() => vi.useFakeTimers());

  it("stays idle and makes no API call for short text", () => {
    const spy = vi.spyOn(api, "previewComplaint");
    render(<DuplicateShield text="short" ward="W" scope="global" threshold={0.78} />);
    act(() => vi.advanceTimersByTime(5000));
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getByTestId("shield-idle")).toBeTruthy();
  });

  it("debounces: rapid typing yields a single preview call, then warns about the duplicate", async () => {
    const spy = vi.spyOn(api, "previewComplaint").mockResolvedValue(PREVIEW_MERGE);
    const { rerender } = render(<DuplicateShield text="big potholes near market" ward="W" scope="global" threshold={0.78} />);
    rerender(<DuplicateShield text="big potholes near market road" ward="W" scope="global" threshold={0.78} />);
    rerender(<DuplicateShield text="big potholes near market road ward 12" ward="W" scope="global" threshold={0.78} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toMatchObject({ text: "big potholes near market road ward 12", match_scope: "global", dedup_threshold: 0.78 });
    const box = screen.getByTestId("shield-result");
    expect(box.textContent).toContain("Already reported");
    expect(box.textContent).toContain("CLU-AAA");
    expect(box.textContent).toContain("0.879");
  });

  it("says a new issue will be created when nothing would merge", async () => {
    vi.spyOn(api, "previewComplaint").mockResolvedValue({ ...PREVIEW_MERGE, would_merge: false, nearby_clusters: [] });
    render(<DuplicateShield text="a brand new kind of issue here" ward="W" scope="ward" threshold={0.8} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    expect(screen.getByTestId("shield-result").textContent).toContain("start a new one");
  });

  it("surfaces API errors without crashing", async () => {
    vi.spyOn(api, "previewComplaint").mockRejectedValue(new Error("boom"));
    render(<DuplicateShield text="a brand new kind of issue here" ward="W" scope="global" threshold={0.78} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    expect(screen.getByText(/Duplicate check unavailable: boom/)).toBeTruthy();
  });
});

describe("Insights", () => {
  beforeEach(() => {
    vi.spyOn(api, "getInsights").mockResolvedValue(INSIGHTS);
    vi.spyOn(api, "getReviewQueue").mockResolvedValue(QUEUE);
  });

  it("renders KPIs, heatmap cells and the export link", async () => {
    render(<Insights departments={DEPTS} onDataChanged={vi.fn()} />);
    await screen.findByText("41");
    expect(screen.getByTitle("Ward 12 × Roads: 7")).toBeTruthy();
    const link = screen.getByText(/Export work orders/).closest("a");
    expect(link.getAttribute("href")).toContain("/export/clusters.csv");
  });

  it("correcting a routing calls the API and shows the learning receipt", async () => {
    const correct = vi.spyOn(api, "correctDepartment").mockResolvedValue({
      complaint: { id: "CMP-1", department_name: "Roads" },
      previous_department_name: "Water",
      centroid_shift: 0.9931,
      feedback_count: 1,
      would_now_route_correctly: false,
    });
    const changed = vi.fn();
    render(<Insights departments={DEPTS} onDataChanged={changed} />);
    const select = await screen.findByLabelText("Department for CMP-1");
    fireEvent.change(select, { target: { value: "d2" } });
    await waitFor(() => expect(correct).toHaveBeenCalledWith("CMP-1", "d2"));
    const receipt = await screen.findByTestId("correction-receipt");
    expect(receipt.textContent).toContain("Water → Roads");
    expect(receipt.textContent).toContain("0.9931");
    expect(changed).toHaveBeenCalled();
  });

  it("bulk import sends one request containing only non-trivial lines", async () => {
    const bulk = vi.spyOn(api, "bulkImport").mockResolvedValue({ imported: 2, merged: 1, new_clusters: 1, needs_review: 0, embed_calls: 1 });
    render(<Insights departments={DEPTS} onDataChanged={vi.fn()} />);
    const box = await screen.findByLabelText("Tickets, one per line");
    fireEvent.change(box, { target: { value: "Pothole on MG Road\n\n  \nab\nGarbage not collected" } });
    fireEvent.click(screen.getByText(/Import 2 tickets/));
    await waitFor(() => expect(bulk).toHaveBeenCalledTimes(1));
    expect(bulk.mock.calls[0][0].items.map((i) => i.text)).toEqual(["Pothole on MG Road", "Garbage not collected"]);
    expect((await screen.findByTestId("bulk-result")).textContent).toContain("1 Param 2 call");
  });
});

describe("api helpers", () => {
  it("builds the CSV export URL with only defined filters", () => {
    expect(api.exportClustersUrl()).toMatch(/\/export\/clusters\.csv$/);
    expect(api.exportClustersUrl({ priority: "High", department_id: "" })).toMatch(/\?priority=High$/);
  });
});
