import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { router } from "@/routes";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { PeriodProvider } from "@/context/PeriodContext";
import { AuroraBackground } from "@/components/motion/AuroraBackground";
import "@/styles/index.css";
import "@/styles/print.css";
import "@/styles/prototype.css";
import "@/styles/details.css";
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <PeriodProvider>
          <AuroraBackground />
          <RouterProvider router={router} />
        </PeriodProvider>
      </AuthProvider>
    </ThemeProvider>
  </StrictMode>,
);
