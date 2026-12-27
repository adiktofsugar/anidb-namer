import type { Configuration } from "electron-builder";
import electronPackage from "electron/package.json" with { type: "json" };

const config: Configuration = {
  // Windows treats a different id as a different app, so changing this breaks upgrades.
  appId: "rocks.sackof.anidb-namer",
  productName: "AniDB Namer",
  // The install folder is named after the package, and a scoped name makes an ugly one.
  extraMetadata: { name: "anidb-namer" },
  // electron-builder only looks for Electron in this package, but npm hoists it to the root.
  electronVersion: electronPackage.version,
  directories: { output: "dist" },
  files: ["out/**"],
  // Returning false leaves node_modules out; electron-vite already bundled everything.
  beforeBuild: async () => false,
  win: { target: { target: "nsis", arch: "x64" } },
  nsis: { oneClick: true, perMachine: false },
  publish: null,
};

export default config;
