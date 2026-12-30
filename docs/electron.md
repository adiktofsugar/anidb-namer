# Electron app

How the desktop app is put together and built. `docs/architecture.md` covers what belongs in which
package and what goes in a store.

## Processes

- **Renderer**: Svelte and the MobX stores, the same store code the CLI runs. Its `NamerApi` is
  `IpcNamerApi`, which forwards every call to the main process.
- **Main**: the Node services, behind `LocalNamerApi`.
- **Preload**: exposes only the calls the page needs, as `window.desktop`.

The stores live in the renderer so there's one copy of the state, next to the UI that shows it.
Keeping them in main would mean syncing a second copy to the renderer. The cost is that everything
passed to `NamerApi` has to survive IPC serialization.

`contextIsolation` is on and `nodeIntegration` is off. The page can already rename files through the
bridge; with Node access, any script injected into it could do anything.

`fromMobx(() => expr)` makes store state reactive in Svelte. It only notices what `expr` reads, so
map to plain values instead of returning an observable array.

## Build quirks

- **`externalizeDeps: false`**: electron-vite leaves `dependencies` out of the bundle by default,
  but `core` ships TypeScript source, which Electron can't load.
- **`install-electron`**: Electron downloads its binary on first launch, not at install, and
  electron-vite expects it to be there already. The scripts run this first.
- **Separate renderer tsconfig**: DOM types clash with Node's in core's services.

## CI

`.github/workflows/ci.yml` runs on every push to `main` and every pull request. On Windows, macOS, and
Linux it runs the unit tests, builds the installer, and runs the e2e tests against the packaged app.
The installers are attached to the run as artifacts; downloading them needs a GitHub login.

## Releasing

Pushing a `v*` tag runs CI and, if every platform passes, publishes the installers as a GitHub
Release. The tag has to match the version in `packages/desktop/package.json`.

```sh
npm version 1.1.0 --workspaces --include-workspace-root --no-git-tag-version
git commit -am "Release 1.1.0"
git tag v1.1.0
git push origin main v1.1.0
```

The download instructions at the top of each release come from `.github/release-notes.md`.

## Building for macOS and Linux

- `npm run package-mac` writes a `.dmg` each for Apple Silicon (`arm64`) and Intel. It needs a Mac.
  The app is only ad-hoc signed, not notarized, so macOS blocks a downloaded copy until it's allowed
  under System Settings > Privacy & Security.
- `npm run package-linux` writes an x64 `.AppImage`. Downloading usually drops the executable bit, so
  run `chmod +x` on it first.

## Building the Windows installer

`npm run package` writes `packages/desktop/dist/anidb-namer-<version>-win-x64.exe`, a one-click
installer for the current user. It isn't signed, so SmartScreen may warn about downloaded copies.

### Wine (Linux only)

To make the uninstaller, electron-builder has to run a small Windows program during the build.
Windows runs it directly. Linux needs Wine, including 32-bit support, because that program is
32-bit. On Fedora:

```sh
sudo dnf install wine-core.x86_64 wine-core.i686
```

- **`could not load kernel32.dll`**: Wine ran before the 32-bit package was installed, so its
  profile (`~/.wine`) is 64-bit only. Move the profile away and Wine makes a new one.
- **Don't use `toolsets.wine: "1.0.1"`**, electron-builder's own Wine download. The Linux archive
  contains no Windows DLLs, so it can't start (seen with electron-builder 26.18.0).

## Icon

`packages/desktop/build/icon.png` is cropped from `icon-source.png`. electron-builder finds it by its
name and makes the `.ico` from it, so it isn't in the config. It has to be at least 256x256. macOS
needs at least 512x512, so its icon is made from `icon-source.png`. The main process also uses
`icon.png` as the window icon.

## App ID

`rocks.sackof.anidb-namer`, set in `packages/desktop/electron-builder.config.ts`. Windows treats
a different ID as a different app, so changing it breaks upgrades for anyone who has it installed.

## Watching the e2e tests

On Linux the e2e tests run without opening a window. To watch them, use
`SHOW_WINDOW=1 npm run e2e-test`. On Windows and macOS the window always shows.

## Testing an installed copy

The e2e tests drive the local build by default. To test an installed or packaged copy, set
`ANIDB_NAMER_EXE` to the full path of its executable. For the Windows app, run them with Node on
Windows.

## Why these tools

- **Electron**: it runs the TypeScript core as it is. Its size and memory use don't matter much for
  a personal tool. Because of the core/stores split, trying Electrobun later would only touch
  `packages/desktop`.
- **electron-vite**, not Electron Forge: Forge's main extra is packaging, which can be added
  separately, and its Vite plugin was experimental and needed workarounds for npm workspaces. Not
  esbuild or Rspack: Svelte's official plugin is for Vite, and Vitest already brings Vite in.
- **electron-builder**, not `@electron/packager`, which only makes an app folder, not an installer.

Frameworks compared in December 2026:

| Option | UI / backend | Reuses the TS core? | Size | Maturity |
|---|---|---|---|---|
| **Electron** (chosen) | Web + Node | As-is | ~80–200 MB | Most mature, huge ecosystem |
| Electrobun (runner-up) | Web + Bun, system webview | Probably (Bun's Node compat; got/zlib unverified) | Small | v1 stable (1.18.x), young; macOS 14+, Win 11+, Ubuntu 22.04+ official |
| Tauri 2 | Web + Rust | Only as a compiled Node/Bun sidecar over IPC, or a Rust rewrite | ~3–15 MB + sidecar | Mature; webview differences (WebKitGTK on Linux) |
| Wails | Web + Go | No (Go rewrite) | Small | v2 stable; v3 beta/just stable |
| Flutter | Dart, own renderer | No (Dart rewrite, non-web UI) | ~20–80 MB | Desktop stable; plugin coverage varies |
| Compose MP / MAUI / Avalonia / Qt / Slint | Kotlin / C# / C++ / Rust | No | Varies | Mature |

Sources:
[LabHub framework comparison](https://labhub.hopto.org/blog/culture/2026-05-14-desktop-app-frameworks-2026-tauri-electron-wails-compose-multiplatform-maui-flutter-comparison-deep-dive-2026?lang=en),
[Electrobun v1 announcement](https://blackboard.sh/blog/electrobun-v1/),
[Tauri: Node.js as a sidecar](https://v2.tauri.app/learn/sidecar-nodejs/),
[Flutter desktop docs](https://docs.flutter.dev/platform-integration/desktop),
[Wails releases](https://github.com/wailsapp/wails/releases).
