import { createContext, useContext, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useThemeReveal } from "@/components/motion/ThemeReveal";
const C = createContext({ theme: "dark", toggle: () => {} });
export function ThemeProvider({ children }) {
  const { reveal, mask } = useThemeReveal();
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("konta-theme") === "light" ? "light" : "dark"; }
    catch { return "dark"; }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      if (localStorage.getItem("konta-theme") !== theme)
        localStorage.setItem("konta-theme", theme);
    }
    catch { /* The selected in-memory theme remains usable without persistence. */ }
  }, [theme]);
  useEffect(() => {
    const syncTheme = (event) => {
      try {
        if (event.storageArea !== localStorage || (event.key !== "konta-theme" && event.key !== null)) return;
        setTheme(event.newValue === "light" ? "light" : "dark");
      } catch { /* Keep the current in-memory theme if storage is unavailable. */ }
    };
    window.addEventListener("storage", syncTheme);
    return () => window.removeEventListener("storage", syncTheme);
  }, []);
  return (
    <C.Provider
      value={{
        theme,
        toggle: (origin) =>
          reveal(
            () =>
              flushSync(() =>
                setTheme((t) => (t === "dark" ? "light" : "dark")),
              ),
            origin,
          ),
      }}
    >
      {mask}
      {children}
    </C.Provider>
  );
}
export const useTheme = () => useContext(C);
