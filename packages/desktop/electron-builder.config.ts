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
  // GitHub replaces spaces in release file names, and the default name doesn't say which Mac is which.
  artifactName: "anidb-namer-${version}-${os}-${arch}.${ext}",
  files: ["out/**"],
  // Returning false leaves node_modules out; electron-vite already bundled everything.
  beforeBuild: async () => false,
  win: { target: { target: "nsis", arch: "x64" } },
  nsis: { oneClick: true, perMachine: false },
  mac: {
    target: { target: "dmg", arch: ["arm64", "x64"] },
    // macOS icons have to be at least 512x512, and icon.png is smaller.
    icon: "build/icon-source.png",
    category: "public.app-category.utilities",
    // Ad-hoc signing. Apple Silicon refuses to run an app with no signature at all.
    identity: "-",
  },
  linux: { target: { target: "AppImage", arch: "x64" }, category: "Utility" },
  publish: null,
};

export default config;
