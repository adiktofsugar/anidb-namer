import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "electron-vite";

// Dependencies are bundled because `@anidb-namer/core` ships TypeScript source, which
// Electron can't load. CommonJS because sandboxed preloads can't be ES modules.
const nodeSideBuild = {
  externalizeDeps: false,
  rolldownOptions: { output: { format: "cjs" } },
} as const;

export default defineConfig({
  main: { build: nodeSideBuild },
  preload: { build: nodeSideBuild },
  renderer: { plugins: [svelte()] },
});
