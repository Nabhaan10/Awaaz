const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";

const OFFICER_KEY_STORAGE = "awaaz.officerKey";

export const officerSession = {
  get: () => sessionStorage.getItem(OFFICER_KEY_STORAGE) || "",
  set: (key) => sessionStorage.setItem(OFFICER_KEY_STORAGE, key),
  clear: () => sessionStorage.removeItem(OFFICER_KEY_STORAGE),
};

const TOKEN_KEY = "awaaz.token";

/** The signed-in citizen's session token (kept in this browser only). */
export const authSession = {
  get: () => {
    try { return localStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; }
  },
  set: (token) => { try { localStorage.setItem(TOKEN_KEY, token); } catch { /* storage unavailable */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ } },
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
  const token = authSession.get();
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(officerKey ? { "X-Officer-Key": officerKey } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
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
  return response.status === 204 ? null : response.json();
}

/** Map an error to a translation key so citizens always see a plain sentence in their language. */
export function errorKey(err) {
  if (err?.code === "network") return "err.network";
  const byCode = {
    invalid_credentials: "err.invalidLogin",
    email_taken: "err.emailTaken",
    invalid_email: "err.invalidEmail",
    weak_password: "err.weakPassword",
    invalid_name: "err.invalidName",
    login_required: "err.loginRequired",
  };
  if (byCode[err?.code]) return byCode[err.code];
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
  Low: "bg-brand-100 text-brand-900 border-brand-300",
};

export const publicApi = {
  getDepartments: () => request("/departments"),
  getStats: () => request("/public/stats"),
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
  demoLogin: () => request("/officer/demo-login", { method: "POST" }),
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

export const authApi = {
  register: (body) => request("/auth/register", { method: "POST", body: JSON.stringify(body) }),
  login: (body) => request("/auth/login", { method: "POST", body: JSON.stringify(body) }),
  logout: () => request("/auth/logout", { method: "POST" }),
  me: () => request("/auth/me"),
  deleteAccount: (password) => request("/auth/delete-account", { method: "POST", body: JSON.stringify({ password }) }),
  history: ({ status = "", q = "" } = {}) => {
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    if (q) p.set("q", q);
    return request(`/me/complaints${p.toString() ? `?${p}` : ""}`);
  },
};
