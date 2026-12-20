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
npm link                       # puts `anidb-name` on PATH
```

## Development

```sh
npm test            # vitest
npm run typecheck   # tsc
npm start -- <args> # run without linking
```

Classes are wired with tsyringe. tsx and vitest compile with esbuild/oxc, which can't emit
decorator metadata, so every constructor parameter needs an explicit `@inject(Token)`.
Outside dependencies (fs, fetch, anidbjs, anitomy) are injected via tokens in
`src/tokens.ts` and registered in `src/container.ts`.

## AniDB client registration

The AniDB client names in `src/config.ts` belong to this project. If you fork it or reuse
the code, please register your own client on AniDB (create a project under your account,
then add an HTTP client to it) and put its name there instead. AniDB registers HTTP and UDP
clients separately, and a client only works with the API it was registered for. This
project uses the HTTP API.

## AniDB etiquette

AniDB bans clients that hammer the API. Anime responses are cached for 24h in
`~/.cache/anidb-namer/anime/`, and the title dump used for name search is downloaded at
most once a day.
