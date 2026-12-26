import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.js"],
    coverage: {
      include: ["*.js", "routes/**/*.js", "modules/**/*.js"],
      exclude: ["vitest.config.js"],
      thresholds: { lines: 90, branches: 80 },
    },
    setupFiles: ["./test/setup.js"],
    // One shared test database — never run test files in parallel against it.
    fileParallelism: false,
  },
});
