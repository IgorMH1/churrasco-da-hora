import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    name: "unit",
    environment: "node",
    include: ["tests/unit/**/*.unit.test.ts"],
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["models/**/*.ts", "services/**/*.ts", "lib/services/**/*.ts", "utils/**/*.ts"],
    },
  },
});