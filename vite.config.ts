import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      src: path.resolve("lib/ygocarder"),
      "@app": path.resolve("src"),
      buffer: "buffer/",
    },
  },
  define: { "import.meta.env.APP_VERSION": JSON.stringify("proxy-1.0.0") },
  build: { chunkSizeWarningLimit: 1100 },
});
