const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const err = await response.json();
      if (err?.detail) detail = err.detail;
    } catch {
      // ignore non-JSON body
    }
    throw new Error(detail);
  }
  return response.json();
}

export const LANGUAGE_META = {
  en: { label: "EN", name: "English", badgeClass: "bg-slate-100 text-slate-700 border-slate-300" },
  hi: { label: "HI", name: "हिन्दी", badgeClass: "bg-amber-50 text-amber-800 border-amber-300" },
  mr: { label: "MR", name: "मराठी", badgeClass: "bg-orange-50 text-orange-800 border-orange-300" },
  ta: { label: "TA", name: "தமிழ்", badgeClass: "bg-rose-50 text-rose-800 border-rose-300" },
  ml: { label: "ML", name: "മലയാളം", badgeClass: "bg-teal-50 text-teal-800 border-teal-300" },
  "code-mixed": {
    label: "MIX",
    name: "Code-Mixed",
    badgeClass: "bg-violet-50 text-violet-800 border-violet-300",
  },
};

export const PRIORITY_STYLE = {
  Critical: "bg-red-100 text-red-800 border-red-300",
  High: "bg-orange-100 text-orange-800 border-orange-300",
  Medium: "bg-amber-100 text-amber-800 border-amber-300",
  Low: "bg-emerald-100 text-emerald-800 border-emerald-300",
};

export const api = {
  getHealth: () => request("/health"),
  getStats: () => request("/stats"),
  getDepartments: () => request("/departments"),
  getComplaints: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
    ).toString();
    return request(`/complaints${qs ? `?${qs}` : ""}`);
  },
  submitComplaint: (payload) =>
    request("/complaints", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getClusters: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
    ).toString();
    return request(`/clusters${qs ? `?${qs}` : ""}`);
  },
  reclusterClusters: (payload) =>
    request("/clusters/recluster", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateClusterStatus: (clusterId, status) =>
    request(`/clusters/${encodeURIComponent(clusterId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  searchComplaints: (payload) =>
    request("/search", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  previewComplaint: (payload) =>
    request("/complaints/preview", { method: "POST", body: JSON.stringify(payload) }),
  bulkImport: (payload) =>
    request("/complaints/bulk", { method: "POST", body: JSON.stringify(payload) }),
  correctDepartment: (complaintId, departmentId) =>
    request(`/complaints/${encodeURIComponent(complaintId)}/department`, {
      method: "POST",
      body: JSON.stringify({ department_id: departmentId }),
    }),
  getSimilarComplaints: (complaintId, topK = 5) =>
    request(`/complaints/${encodeURIComponent(complaintId)}/similar?top_k=${topK}`),
  getRelatedClusters: (clusterId, topN = 4) =>
    request(`/clusters/${encodeURIComponent(clusterId)}/related?top_n=${topN}`),
  getReviewQueue: () => request("/review-queue"),
  getInsights: () => request("/insights"),
  exportClustersUrl: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
    ).toString();
    return `${API_BASE}/export/clusters.csv${qs ? `?${qs}` : ""}`;
  },
  getEmbeddings2D: () => request("/embeddings/2d"),
  getModelCalls: (limit = 100) => request(`/model-calls?limit=${limit}`),
  resetSeed: () => request("/seed/reset", { method: "POST" }),
};
