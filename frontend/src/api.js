const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const TOKEN_KEY = "worksync-token";
const SESSION_TOKEN_KEY = "worksync-session-token";
const USER_KEY = "worksync-user";

export function getAuthToken() {
  return (
    localStorage.getItem(TOKEN_KEY) ||
    sessionStorage.getItem(SESSION_TOKEN_KEY) ||
    ""
  );
}

export function setAuthSession(token, user, rememberMe = true) {
  clearAuthSession();
  if (rememberMe) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } else {
    sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  }
}

export function getStoredUser() {
  try {
    if (!getAuthToken()) return null;
    const raw =
      localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function updateStoredUser(user) {
  if (localStorage.getItem(TOKEN_KEY)) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } else if (sessionStorage.getItem(SESSION_TOKEN_KEY)) {
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  }
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem("worksync-logged-in");
  localStorage.removeItem("worksync-accounts");
  sessionStorage.removeItem(SESSION_TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(
      "Unable to reach WorkSync server. Make sure the backend is running on port 5000."
    );
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json();
  }

  if (!response.ok) {
    const err = new Error(data?.error || `Request failed (${response.status})`);
    err.status = response.status;
    throw err;
  }

  return data;
}

function toQueryString(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "" && value !== "All") {
      search.set(key, String(value));
    }
  });
  const str = search.toString();
  return str ? `?${str}` : "";
}

export const api = {
  health: () => request("/health"),

  // Auth & Profile
  login: (payload) =>
    request("/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  register: (payload) =>
    request("/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  forgotPassword: (payload) =>
    request("/auth/forgot-password", { method: "POST", body: JSON.stringify(payload) }),
  resetPassword: (payload) =>
    request("/auth/reset-password", { method: "POST", body: JSON.stringify(payload) }),
  getMe: () => request("/auth/me"),
  updateProfile: (payload) =>
    request("/auth/profile", { method: "PUT", body: JSON.stringify(payload) }),

  // Dashboard
  getDashboard: () => request("/dashboard"),

  // Projects
  getProjects: (params) => request(`/projects${toQueryString(params)}`),
  getProject: (id) => request(`/projects/${id}`),
  createProject: (payload) =>
    request("/projects", { method: "POST", body: JSON.stringify(payload) }),
  updateProject: (id, payload) =>
    request(`/projects/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteProject: (id) =>
    request(`/projects/${id}`, { method: "DELETE" }),

  // Tasks
  getTasks: (params) => request(`/tasks${toQueryString(params)}`),
  createTask: (payload) =>
    request("/tasks", { method: "POST", body: JSON.stringify(payload) }),
  updateTask: (id, payload) =>
    request(`/tasks/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteTask: (id) =>
    request(`/tasks/${id}`, { method: "DELETE" }),

  // Developers
  getDevelopers: (params) => request(`/developers${toQueryString(params)}`),
  getDeveloper: (id) => request(`/developers/${id}`),
  createDeveloper: (payload) =>
    request("/developers", { method: "POST", body: JSON.stringify(payload) }),
  updateDeveloper: (id, payload) =>
    request(`/developers/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteDeveloper: (id) =>
    request(`/developers/${id}`, { method: "DELETE" }),

  // Reports
  getReports: (params) => request(`/reports${toQueryString(params)}`),

  // Notifications
  getNotifications: () => request("/notifications"),
  markNotificationRead: (id) =>
    request(`/notifications/${id}/read`, { method: "PATCH" }),
  markAllNotificationsRead: () =>
    request("/notifications/read-all", { method: "POST" }),
  deleteNotification: (id) =>
    request(`/notifications/${id}`, { method: "DELETE" }),

  // Settings
  getSettings: () => request("/settings"),
  updateSettings: (payload) =>
    request("/settings", { method: "PUT", body: JSON.stringify(payload) }),
  manageSampleData: (action) =>
    request("/settings/sample-data", {
      method: "POST",
      body: JSON.stringify({ action }),
    }),
};
