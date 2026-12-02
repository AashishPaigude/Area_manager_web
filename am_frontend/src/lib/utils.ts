import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Derive meaningful QR code identifier from checkpoint name initials.
 * E.g., "Main Gate" -> "MG_QR", "Server Room" -> "SR_QR", "Gate-1" -> "G1_QR".
 */
export function deriveCheckpointQrCode(name?: string | null): string {
  if (!name || !name.trim()) return "CP_QR";
  const parts = name.trim().split(/[\s\-_/]+/).filter(Boolean);
  if (parts.length === 1) {
    const w = parts[0].toUpperCase();
    const match = w.match(/^([A-Z]+)(\d+)?/);
    if (match) {
      const letters = match[1];
      const digits = match[2] || "";
      if (digits) {
        return `${letters.slice(0, 1)}${digits}_QR`;
      }
      return `${letters.slice(0, 2)}_QR`;
    }
    return `${w.slice(0, 2)}_QR`;
  }

  const initials = parts.map((p) => {
    if (/^\d+$/.test(p)) return p;
    const m = p.match(/^([A-Za-z])(\d+)$/);
    if (m) return `${m[1].toUpperCase()}${m[2]}`;
    return p[0].toUpperCase();
  }).join("");

  return `${initials}_QR`;
}

