# anidb-namer

Interactively rename anime files using AniDB episode data.

```
anidb-name <anime> <folder>                      auto-match files, review, rename
anidb-name <anime> --ep <n> <file>               rename one file as episode n
anidb-name <anime> --eps <a>-<b> <folder|files...>
                                                 give episodes a..b to the files in order
  --ep-offset <n>  subtract n from episode numbers parsed from filenames (folder mode)
  --search         treat <anime> as a name even if it's a number (e.g. "86")
  --dry-run        review the plan but don't rename anything
```

`<anime>` is an AniDB URL (`https://anidb.net/anime/18104`), an anime ID, or a name to search for.

Files are renamed to `<English title> - <ep> - <episode title>.<ext>`. Before anything is
renamed you get a list of `original -> new`; pick a row to change its episode, then Apply.

## Setup

```sh
fnm use --install-if-missing   # Node 24, from .node-version
npm install
(cd packages/cli && npm link) # puts `anidb-name` on PATH
```

## Development

```sh
npm test            # vitest, all packages
npm run typecheck   # tsc, all packages
npm start           # desktop app, with hot reload
npm run build       # build the desktop app (skipped if nothing changed)
npm run e2e-test    # build if needed, then drive the real app with Playwright (Linux)
npm run cli -- <args> # run the CLI without linking
```

npm workspaces:

- `packages/core`: everything that isn't UI.
  - `src/services/`: Node-side code (AniDB, title search, file listing and matching,
    renaming).
  - `src/api/`: `NamerApi`, the JSON-only interface the stores use for the outside
    world. `LocalNamerApi` implements it with the services.
  - `src/stores/`: MobX stores (`AnimeStore`, `RenameSessionStore`) that hold all UI
    state.
  - `src/shared/`: pure helpers and types.
  - Stores and shared code import nothing from Node, so a browser renderer can use them
    via `@anidb-namer/core/stores` and `@anidb-namer/core/shared`.
- `packages/cli`: the `anidb-name` terminal UI, rendering the stores with prompts.
- `packages/desktop`: the Electron app. The stores run in the Svelte renderer; the services
  run in the main process, reached over IPC.

Classes are wired with tsyringe. tsx and vitest compile with esbuild/oxc, which can't emit
decorator metadata, so every constructor parameter needs an explicit `@inject(Token)`.
Outside dependencies (fs, fetch, anidbjs, anitomy) are injected via tokens in
`packages/core/src/services/tokens.ts` and registered in
`packages/core/src/services/container.ts`.

Stores use `makeAutoObservable` (MobX 7 only supports standard decorators, which can't be
mixed with tsyringe's legacy ones). They are container-scoped, so each app context gets
its own. Async actions are generator `flow`s; `yield* flowAwait(promise)` gives a typed
result.

## AniDB client registration

The AniDB client names in `packages/core/src/services/config.ts` belong to this project. If you fork it or reuse
the code, please register your own client on AniDB (create a project under your account,
then add an HTTP client to it) and put its name there instead. AniDB registers HTTP and UDP
clients separately, and a client only works with the API it was registered for. This
project uses the HTTP API.

## AniDB etiquette

AniDB bans clients that hammer the API. Anime responses are cached for 24h in
`~/.cache/anidb-namer/anime/`, and the title dump used for name search is downloaded at
most once a day.
