import { useState, useEffect } from "react";

export function useTheme() {
  const [isDark, setIsDark] = useState(() => {
    if (typeof window !== "undefined") {
      // Check if user has explicitly set theme in the new default-dark era
      const hasInitV2 = localStorage.getItem("vigilo_dark_default_v2");
      if (!hasInitV2) {
        localStorage.setItem("vigilo_dark_default_v2", "true");
        localStorage.setItem("theme", "dark");
        return true; // dark mode by default
      }
      const saved = localStorage.getItem("theme");
      if (saved) return saved === "dark";
      return true; // dark mode by default
    }
    return true; // dark mode by default (SSR fallback)
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDark]);

  const toggle = () => setIsDark((prev) => !prev);

  return { isDark, toggle };
}
