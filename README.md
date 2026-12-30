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

## Desktop app

Download it for Windows, macOS, or Linux from the
[latest release](https://github.com/adiktofsugar/anidb-namer/releases/latest).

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
npm run package     # build the Windows installer (see docs/electron.md)
npm run package-mac   # build the macOS .dmg files (needs a Mac)
npm run package-linux # build the Linux AppImage
npm run e2e-test    # build if needed, then drive the real app with Playwright
npm run cli -- <args> # run the CLI without linking
```

npm workspaces:

- `packages/core`: everything that isn't UI.
- `packages/cli`: the `anidb-name` terminal UI.
- `packages/desktop`: the Electron app.

More detail:

- [docs/architecture.md](docs/architecture.md): what belongs in each package and in a store.
- [docs/electron.md](docs/electron.md): the desktop app, and building the installers.

## AniDB client registration

The AniDB client names in `packages/core/src/services/config.ts` belong to this project. If you fork it or reuse
the code, please register your own client on AniDB (create a project under your account,
then add an HTTP client to it) and put its name there instead. AniDB registers HTTP and UDP
clients separately, and a client only works with the API it was registered for: a UDP client
gets error 302 from the HTTP API. This project uses the HTTP API.

## AniDB etiquette

AniDB bans clients that hammer the API. Anime responses are cached for 24h in
`~/.cache/anidb-namer/anime/`, and the title dump used for name search is downloaded at
most once a day.
