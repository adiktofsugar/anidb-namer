import { defineConfig } from "vitest/config";

// tsyringe needs the Reflect polyfill loaded before any decorated class.
const setupFiles = ["reflect-metadata"];

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "core-and-cli",
          setupFiles,
          include: ["packages/{core,cli}/test/**/*.test.ts"],
        },
      },
      {
        // Svelte's server build, the default under Node, never subscribes to anything.
        resolve: { conditions: ["browser"] },
        ssr: { resolve: { conditions: ["browser"] } },
        test: {
          name: "desktop",
          setupFiles,
          include: ["packages/desktop/src/**/__test__/**/*.test.ts"],
          server: { deps: { inline: ["svelte"] } },
        },
      },
    ],
  },
});
