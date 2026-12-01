import { createContext, useContext, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useThemeReveal } from "@/components/motion/ThemeReveal";
const C = createContext({ theme: "dark", toggle: () => {} });
export function ThemeProvider({ children }) {
  const { reveal, mask } = useThemeReveal();
  const [theme, setTheme] = useState(() =>
    localStorage.getItem("konta-theme") === "light" ? "light" : "dark",
  );
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("konta-theme", theme);
  }, [theme]);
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
