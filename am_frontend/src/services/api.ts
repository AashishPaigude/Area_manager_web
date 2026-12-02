import axios from "axios";
import { clearAuthStorage, getStoredAccessToken } from "@/lib/auth";

export const getBaseUrl = (): string => {
  const configured = (import.meta.env.VITE_API_BASE_URL || "").trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  // In production builds, default to same-origin routing via Nginx reverse proxy (/api/v1/...)
  if (!import.meta.env.DEV) {
    return "";
  }

  const hostname = window.location.hostname;
  const host = hostname === "localhost" || !hostname ? "127.0.0.1" : hostname;
  return `http://${host}:8005`;
};

const api = axios.create({
  baseURL: getBaseUrl(),
  headers: {
    "Content-Type": "application/json",
  },
});

// Attach signed JWT Bearer token from authenticated session storage
api.interceptors.request.use(
  (config) => {
    const token = getStoredAccessToken();
    if (token) {
      config.headers["Authorization"] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Handle 401 Unauthorized globally by clearing all auth storage and redirecting to login
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      clearAuthStorage();
      if (typeof window !== "undefined" && window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

export default api;
