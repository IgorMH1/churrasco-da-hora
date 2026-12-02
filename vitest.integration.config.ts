import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    name: "integration",
    environment: "node",
    include: ["tests/integration/**/*.integration.test.ts"],
    testTimeout: 15_000,
    hookTimeout: 15_000,
    clearMocks: true,
  },
});