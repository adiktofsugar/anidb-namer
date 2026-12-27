import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // tsyringe needs the Reflect polyfill loaded before any decorated class.
    setupFiles: ["reflect-metadata"],
    include: ["packages/*/test/**/*.test.ts"],
  },
});
