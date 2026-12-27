# Electron desktop app

Goal: a GUI for anidb-namer that shares `@anidb-namer/core` (services, `NamerApi`, MobX
stores) with the CLI. The terminal UI was good enough to prove the idea; real editing
(the `original -> new` list, search, fixing episodes) wants a proper window.

## Done (Step 1)

- npm workspaces: `packages/core` (services, api, stores, shared) and `packages/cli`.
- All UI state lives in MobX stores (`AnimeStore`, `RenameSessionStore`). The CLI is now
  just a terminal renderer for them.
- Stores and shared code are Node-free and reach the outside world only through the
  injected `NamerApi` (`NAMER_API` token). The CLI injects `LocalNamerApi`.

## Decisions

- **Electron**, scaffolded with Electron Forge's official `vite-typescript` template
  (Forge 8.1 / Electron 45 as of Dec 2026).
- **Svelte 5** renderer.
- **MobX 7 stores live in the renderer.** Services stay in the main process behind
  `NamerApi`. The renderer injects an `IpcNamerApi` under `NAMER_API`, so the stores are
  the same code the CLI runs.
  - Rejected: stores in main, synced to the renderer (two copies of the state, more
    plumbing).
  - Rejected: `nodeIntegration` in the renderer (Electron warns against it; any XSS gets
    Node).
- `contextIsolation` on, `nodeIntegration` off, and a preload script that exposes only
  what's needed.
- **Desktop framework research** (Dec 2026; the deciding factor was reusing the TS
  core):

| Option | UI / backend | Reuses the TS core? | Size | Maturity |
|---|---|---|---|---|
| **Electron** (chosen) | Web + Node | As-is | ~80–200 MB | Most mature, huge ecosystem |
| Electrobun (runner-up) | Web + Bun, system webview | Probably (Bun's Node compat; got/zlib unverified) | Small | v1 stable (1.18.x), young; macOS 14+, Win 11+, Ubuntu 22.04+ official |
| Tauri 2 | Web + Rust | Only as a compiled Node/Bun sidecar over IPC, or a Rust rewrite | ~3–15 MB + sidecar | Mature; webview differences (WebKitGTK on Linux) |
| Wails | Web + Go | No (Go rewrite) | Small | v2 stable; v3 beta/just stable |
| Flutter | Dart, own renderer | No (Dart rewrite, non-web UI) | ~20–80 MB | Desktop stable; plugin coverage varies |
| Compose MP / MAUI / Avalonia / Qt / Slint | Kotlin / C# / C++ / Rust | No | Varies | Mature |

  For a personal tool, Electron's size and memory don't matter much. Because of the
  core/stores split, trying Electrobun later would only touch the desktop package.

  Sources:
  [LabHub framework comparison](https://labhub.hopto.org/blog/culture/2026-05-14-desktop-app-frameworks-2026-tauri-electron-wails-compose-multiplatform-maui-flutter-comparison-deep-dive-2026?lang=en),
  [Electrobun v1 announcement](https://blackboard.sh/blog/electrobun-v1/),
  [Tauri: Node.js as a sidecar](https://v2.tauri.app/learn/sidecar-nodejs/),
  [Flutter desktop docs](https://docs.flutter.dev/platform-integration/desktop),
  [Wails releases](https://github.com/wailsapp/wails/releases),
  [Electron Forge Vite + TypeScript template](https://electronforge.io/templates/vite-+-typescript).

## Remaining work

1. `packages/desktop` from the Forge `vite-typescript` template, added to the workspaces.
2. **Check early** that Forge's Vite build keeps tsyringe's parameter decorators (it needs
   legacy `experimentalDecorators`) for both the main process and the renderer (stores use
   `@scoped` + `@inject`).
3. Main process:
   - Call `registerDependencies(container)` and resolve `LocalNamerApi`.
   - One generic bridge: `ipcMain.handle("namer:<method>", ...)` for each `NamerApi`
     method.
   - Turn progress callbacks (`searchTitles`, `applyRenames`) into
     `webContents.send("namer:progress", requestId, ...)`.
   - A native folder picker (`dialog.showOpenDialog`).
4. Preload: `contextBridge.exposeInMainWorld` with `invoke(method, args)`,
   `onProgress(...)`, and `pickFolder()`.
5. Renderer:
   - `IpcNamerApi` implements `NamerApi` over the preload bridge and matches progress
     events to calls by request ID.
   - A child container registers it as `NAMER_API` and resolves `AnimeStore` /
     `RenameSessionStore`.
   - Import only `@anidb-namer/core/stores` and `@anidb-namer/core/shared` (never the
     package root, which pulls in Node services).
6. `fromMobx(() => expr)` Svelte adapter: Svelte's `createSubscriber` plus a MobX
   `reaction`, so components re-render on store changes. There's no maintained library;
   `svelte-mobx` was last updated in 2022.
7. First screen:
   - Anime input with search results.
   - Folder picker (and drag-and-drop).
   - Editable `original -> new` list with problem markers, the offset hint, and Apply with
     progress.
8. Packaging with Forge makers for Linux, Windows, and macOS.

## Facts to remember

- AniDB clients (project "anidb-namer", https://anidb.net/software/26183):
  - HTTP `anidbnamerhttp` v1: used.
  - UDP `anidbnamercli` v1: unused. UDP can identify files by ed2k hash, which might be a
    good "auto-detect" feature someday.
  - HTTP and UDP clients are registered separately, and a UDP client gets error 302 from
    the HTTP API.
- The anime cache and the title dump are each refreshed at most once per 24h. AniDB bans
  clients that re-fetch.
- prompts' `autocomplete` submits the highlighted item on Escape; the CLI uses `select`.
- MobX 7 supports only standard decorators, and tsyringe needs legacy ones, so stores use
  `makeAutoObservable` with injected dependencies excluded (`{ api: false, ... }`). If MobX
  decorators are ever wanted, switch DI to Needle DI (standard decorators, `inject()`
  defaults).
- Async store actions are generator `flow`s using `yield* flowAwait(promise)` for typed
  results. Callers outside a store use `flowResult(store.action())`.
- Stores pass plain copies (`toJS`, or rebuilt objects) to `NamerApi`. MobX proxies can't
  be structured-cloned over IPC.
- `TargetNamer` uses `pathe`, which always returns forward slashes. Compare paths with
  `TargetNamer.samePath`.
- tsx only applies tsconfig to files its `include` covers, and it finds tsconfig from the
  cwd. The CLI launcher passes the repo's tsconfig explicitly, and anything else that runs
  TS (Electron dev) has to as well.
