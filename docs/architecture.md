# Architecture

The CLI and the desktop app are two front ends over the same core. Anything both would need
belongs in `core`, so they can't come to behave differently.

## Packages

| Package            | Holds                                                                               | Doesn't hold                                  |
| ------------------ | ----------------------------------------------------------------------------------- | --------------------------------------------- |
| `packages/core`    | Every rule about matching, naming, and renaming, plus the state of a rename session | Anything about how it's displayed             |
| `packages/cli`     | Argument parsing, prompts, terminal output                                          | Rename rules, or state that outlives a prompt |
| `packages/desktop` | Windows, IPC, Svelte components                                                     | Rename rules, or a second copy of store state |

Inside `core`:

- `src/shared/`: types and pure logic. No Node, no state.
- `src/stores/`: MobX stores. No Node.
- `src/api/`: `NamerApi`, the stores' only way to reach the outside world, and `LocalNamerApi`,
  which implements it with the services.
- `src/services/`: everything that touches Node: AniDB, the disk, the caches.

The desktop renderer is a browser page, so it imports only `@anidb-namer/core/shared` and
`@anidb-namer/core/stores`. The package root also exports the Node services.

## What goes in a store

Put it in a store if both front ends would need it, or if getting it wrong could rename the
wrong file:

- What the user is working on: the anime, the files, their episodes, the offset.
- Anything worked out from that: new names, problems, whether it's safe to apply. Make these
  getters, not fields to keep in sync.
- The progress and outcome of async work.

Keep it out of a store if it's:

- **Only about one front end**: the text in an input, the highlighted row, an open dialog. Use
  Svelte `$state` or a local variable.
- **Pure logic**: put it in `shared/` and have the store call it.
- **Disk or network access**: put it in a service and add a method to `NamerApi`.

An episode number only means something for the anime it was matched against. After the anime
changes, the folder has to be matched again before anything is renamed. `RenameSessionStore`
enforces this with `isPlanCurrent`. Episodes the user gave directly (`--ep`, `--eps`) aren't tied to
an anime.

Whether a file is selected is separate from whether it has an episode. A selected file without one is
unfinished, and the desktop app won't rename anything until it's fixed or deselected. The CLI has no
checkboxes, so it selects every file from the series and skips those without an episode.

If no file's episode is in the anime, `loadFolder` selects nothing. The numbers probably count from an
earlier season, and only the user knows how they line up.

## Guessing the anime

`AnimeGuesser` suggests anime from the titles in the filenames, then from the folder's name, or its
parent's if the folder is just "Season 2". Titles that match exactly, season included, come before
fuzzy matches, because fuzzy ranking often puts season 1 above the season in the filename.

A guess is only ever a list to pick from. An exact title can still be the wrong anime: "Fruits Basket"
is the 2001 series, but files of the 2019 one are often named the same.

The desktop app guesses again whenever a different folder is opened. Keeping the old anime would be
risky, since another season's files usually pass for the same series.

## Writing stores

- `NamerApi` arguments and results are plain JSON, because the desktop app sends them over IPC.
  Pass copies (using `toJs`, for example) because MobX proxies can't be structured-cloned. The CLI
  makes no IPC calls, so it won't show the mistake.
- Async actions are generator flows. `yield* flowAwait(promise)` gives a typed result where a bare
  `yield` gives `any`. Callers outside a store use `flowResult(store.action())`.
- Stores use `makeAutoObservable`, with injected dependencies excluded (`{ api: false, ... }`).
  MobX 7 supports only standard decorators and tsyringe needs legacy ones, so they can't be mixed.
  To use MobX decorators, switch to a DI library with standard ones, such as Needle DI.
- Stores are singletons.

## Dependency injection

Classes are wired with tsyringe. tsx and Vitest can't emit decorator metadata, so every
constructor parameter needs an explicit `@inject(Token)`. Outside dependencies (fs, fetch, anidbjs,
anitomy) have tokens in `services/tokens.ts` and are registered in `services/container.ts`.

Unit tests don't use the container. Construct the class with `new` and pass in fakes. The exception
is a test of the wiring itself.

## Paths

`shared/` and the stores use `pathe`, since `node:path` isn't available in the renderer. It always
returns forward slashes, even on Windows, so compare paths with `TargetNamer.samePath`, never `===`.

## Running TypeScript with tsx

tsx looks for `tsconfig.json` in the current directory, and applies it only to files its `include`
covers. Without it, tsyringe's decorators fail. Anything that runs the source through tsx has to
pass the repo's tsconfig explicitly, as `packages/cli/bin/anidb-name.js` does.
