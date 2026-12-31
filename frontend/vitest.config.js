import { defineConfig } from "vitest/config";
export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    minWorkers: 1,
    maxWorkers: 1,
    include: ["tests/**/*.test.js"],
  },
});
