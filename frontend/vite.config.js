import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { fileURLToPath, URL } from "node:url";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Windows edits across Docker bind mounts can miss native file-change events.
  server: { watch: { usePolling: true } },
  test: { include: ["src/**/*.test.{js,jsx}"] },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
