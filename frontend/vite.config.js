import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { normalizePath, transformWithOxc } from "vite";
import { fileURLToPath, URL } from "node:url";

const sourceDirectory = normalizePath(
  fileURLToPath(new URL("./src/", import.meta.url)),
);

// Keep React's existing JSX markup in .js files, including Fast Refresh in dev.
function jsxInJavaScript() {
  let production;
  return {
    name: "konta-jsx-in-js",
    enforce: "pre",
    configResolved(config) {
      production = config.isProduction;
    },
    async transform(code, id) {
      const filename = normalizePath(id.split("?")[0]);
      if (!filename.startsWith(sourceDirectory) || !filename.endsWith(".js"))
        return;
      return transformWithOxc(code, filename, {
        lang: "jsx",
        jsx: {
          runtime: "automatic",
          development: !production,
          // The React plugin adds Fast Refresh after this JSX conversion.
          refresh: false,
        },
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [jsxInJavaScript(), react()],
  // Windows edits across Docker bind mounts can miss native file-change events.
  server: { watch: { usePolling: true } },
  optimizeDeps: {
    rolldownOptions: { moduleTypes: { ".js": "jsx" } },
  },
  test: { include: ["src/**/*.test.js"] },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
