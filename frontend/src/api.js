const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";

const OFFICER_KEY_STORAGE = "polydesk.officerKey";

export const officerSession = {
  get: () => sessionStorage.getItem(OFFICER_KEY_STORAGE) || "",
  set: (key) => sessionStorage.setItem(OFFICER_KEY_STORAGE, key),
  clear: () => sessionStorage.removeItem(OFFICER_KEY_STORAGE),
};

/** Error with a stable, translatable `code` (never raw server text) and the HTTP status. */
export class ApiError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

async function request(path, options = {}) {
  const officerKey = officerSession.get();
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(officerKey ? { "X-Officer-Key": officerKey } : {}),
        ...(options.headers || {}),
      },
    });
  } catch {
    throw new ApiError("network", 0);
  }

  if (!response.ok) {
    let code = response.status === 429 ? "too_many_requests" : response.status === 404 ? "not_found" : "error";
    try {
      const err = await response.json();
      if (typeof err?.detail === "string") code = err.detail;
    } catch {
      // non-JSON error body: keep the status-derived code
    }
    throw new ApiError(code, response.status);
  }
  return response.json();
}

/** Map an error to a translation key so citizens always see a plain sentence in their language. */
export function errorKey(err) {
  if (err?.code === "network") return "err.network";
  if (err?.status === 429) return "err.rate";
  if (err?.code === "service_busy" || err?.status === 503) return "err.busy";
  return "err.generic";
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

export const publicApi = {
  getDepartments: () => request("/departments"),
  getWards: () => request("/public/wards"),
  getIssues: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
    ).toString();
    return request(`/public/issues${qs ? `?${qs}` : ""}`);
  },
  preview: (payload) => request("/complaints/preview", { method: "POST", body: JSON.stringify(payload) }),
  submit: (payload) => request("/complaints", { method: "POST", body: JSON.stringify(payload) }),
  track: (id) => request(`/track/${encodeURIComponent(id.trim())}`),
  support: (issueId, payload = {}) =>
    request(`/issues/${encodeURIComponent(issueId)}/support`, { method: "POST", body: JSON.stringify(payload) }),
};

export const api = {
  checkOfficerKey: () => request("/officer/session"),
  getStats: () => request("/stats"),
  getDepartments: () => request("/departments"),
  getClusters: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
    ).toString();
    return request(`/clusters${qs ? `?${qs}` : ""}`);
  },
  updateClusterStatus: (clusterId, status) =>
    request(`/clusters/${encodeURIComponent(clusterId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  searchComplaints: (payload) => request("/search", { method: "POST", body: JSON.stringify(payload) }),
  bulkImport: (payload) => request("/complaints/bulk", { method: "POST", body: JSON.stringify(payload) }),
  correctDepartment: (complaintId, departmentId) =>
    request(`/complaints/${encodeURIComponent(complaintId)}/department`, {
      method: "POST",
      body: JSON.stringify({ department_id: departmentId }),
    }),
  getRelatedClusters: (clusterId, topN = 4) =>
    request(`/clusters/${encodeURIComponent(clusterId)}/related?top_n=${topN}`),
  getReviewQueue: () => request("/review-queue"),
  getInsights: () => request("/insights"),
  getEmbeddings2D: () => request("/embeddings/2d"),
  getModelCalls: (limit = 100) => request(`/model-calls?limit=${limit}`),
  /** CSV needs the key header, so it is fetched and saved as a blob rather than linked. */
  exportClustersCsv: async (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
    ).toString();
    const res = await fetch(`${API_BASE}/export/clusters.csv${qs ? `?${qs}` : ""}`, {
      headers: { "X-Officer-Key": officerSession.get() },
    });
    if (!res.ok) throw new ApiError("error", res.status);
    return res.blob();
  },
};
