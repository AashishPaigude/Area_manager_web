/**
 * Utility for resolving media paths (photos, videos, attachments) to accessible URLs.
 * Supports local development proxy (/uploads), explicit VITE_MEDIA_BASE_URL / VITE_API_BASE_URL,
 * and unified production Nginx reverse-proxy routing.
 */

export function resolveMediaUrl(path?: string | null): string {
  if (!path || typeof path !== "string") return "";
  const trimmed = path.trim();
  if (!trimmed) return "";

  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:")
  ) {
    return trimmed;
  }

  const cleanPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;

  const mediaBase = (import.meta.env.VITE_MEDIA_BASE_URL || "").trim();
  if (mediaBase) {
    return `${mediaBase.replace(/\/+$/, "")}${cleanPath}`;
  }

  const apiBase = (import.meta.env.VITE_API_BASE_URL || "").trim();
  if (apiBase) {
    return `${apiBase.replace(/\/+$/, "")}${cleanPath}`;
  }

  return cleanPath;
}

export function isVideoMedia(path?: string | null): boolean {
  if (!path || typeof path !== "string") return false;
  const lower = path.toLowerCase().split("?")[0];
  return (
    lower.endsWith(".mp4") ||
    lower.endsWith(".mov") ||
    lower.endsWith(".webm") ||
    lower.endsWith(".m4v") ||
    lower.endsWith(".3gp") ||
    lower.endsWith(".avi") ||
    lower.endsWith(".mkv")
  );
}
