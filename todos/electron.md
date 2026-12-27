# Electron desktop app

Goal: a GUI for anidb-namer that shares `@anidb-namer/core` (services, `NamerApi`, MobX
stores) with the CLI. The terminal UI was good enough to prove the idea; real editing
(the `original -> new` list, search, fixing episodes) wants a proper window.

Decisions and lasting facts are in `docs/architecture.md` and `docs/electron.md`.

## Done (Step 1)

- npm workspaces: `packages/core` (services, api, stores, shared) and `packages/cli`.
- All UI state lives in MobX stores (`AnimeStore`, `RenameSessionStore`). The CLI is now
  just a terminal renderer for them.
- Stores and shared code are Node-free and reach the outside world only through the
  injected `NamerApi` (`NAMER_API` token). The CLI injects `LocalNamerApi`.

## Done (Step 2)

- `packages/desktop`: an electron-vite app running the shared stores in the renderer through
  `IpcNamerApi`, with `LocalNamerApi` in the main process.
- `fromMobx(() => expr)` makes store state reactive in Svelte.
- A bare screen: look up an anime, choose a folder, preview, and rename. Renaming is only
  enabled when every file matches an episode with no problems
  (`RenameSessionStore.isExactMatch`).
- `npm run e2e-test` renames real files through the built app.

## Done (Step 3)

- `npm run package` builds a one-click, per-user Windows installer from WSL.
- Verified on Windows: install, reinstall, uninstall, and the e2e tests against the installed
  app (`ANIDB_NAMER_EXE`).

## Done (Step 4)

- Folder first, then anime. The folder's files are listed before there's an anime.
- Files can be deselected. Ones without a matching episode block renaming until they are.
- Episode numbers are edited in the list, and a change can be carried down to the files below, by
  shifting or by counting up. This covers the CLI's `--ep-offset` and `--eps`.
- Styling and layout, following the system's light or dark theme.

## Done (Step 5)

- Opening a folder lists the anime it might be for, going by the file and folder names. The user
  always picks. Changing folders clears the anime.
- Folders can be dropped on the window.
- App icon.

## Remaining work

1. Once the repo is public: a CI workflow that builds installers on Windows, Linux, and macOS
   runners. Add Linux (AppImage) and macOS targets to `electron-builder.config.ts`; macOS needs a
   Mac to build. A Windows runner doesn't need Wine.
2. Code signing: Windows to avoid SmartScreen warnings, and macOS signing and notarization.
3. Rename openings, endings, specials, and trailers: see [non-regular-files.md](non-regular-files.md).
4. Low priority: renames where one file's new name is another file's current name. Useful for fixing
   a wrong offset after renaming, when every file has to move by 1 or 2 episodes. The existing-file
   check has to ignore files that are themselves moving, and the renames need a safe order or
   temporary names.
