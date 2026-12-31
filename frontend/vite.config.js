import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
const origin = process.env.API_INTERNAL_ORIGIN ?? "http://127.0.0.1:4100";
export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: Number(process.env.FRONTEND_PORT ?? 5174),
    strictPort: true,
    proxy: { "/api": origin, "/health": origin },
  },
  preview: {
    host: "127.0.0.1",
    port: 4174,
    proxy: { "/api": origin, "/health": origin },
  },
});
