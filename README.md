# AniDB Namer

Rename anime files using episode data from [AniDB](https://anidb.net). You see every new name, and can
fix any that are wrong, before anything is renamed.

```
[Group] Test Show - 01.mkv  ->  Test Show - 01 - The Start.mkv
```

There's a desktop app for Windows, macOS, and Linux, and a command-line version, `anidb-name`.

![A folder matched to an anime, with the new name for each file](screenshots/3%20-%20matched.png)

## Contents

- [Desktop app](#desktop-app)
  - [Install](#install)
  - [Rename a folder](#rename-a-folder)
  - [Fix episode numbers](#fix-episode-numbers)
- [Command line](#command-line)
  - [Set up](#set-up)
  - [Usage](#usage)
- [How files are named](#how-files-are-named)
- [Development](#development)
- [AniDB client registration](#anidb-client-registration)
- [AniDB etiquette](#anidb-etiquette)

## Desktop app

### Install

Download the file for your system from the
[latest release](https://github.com/adiktofsugar/anidb-namer/releases/latest):

| System | File ends with | First launch |
|---|---|---|
| Windows | `win-x64.exe` | If SmartScreen warns about it, choose More info > Run anyway |
| Mac, Apple Silicon | `mac-arm64.dmg` | Allow it under System Settings > Privacy & Security |
| Mac, Intel | `mac-x64.dmg` | Same as Apple Silicon |
| Linux | `linux-x86_64.AppImage` | Run `chmod +x` on it first |

The warnings appear because the app isn't signed with a paid developer certificate.

### Rename a folder

1. **Choose a folder**, or drop one on the window. The app lists the video and subtitle files in it,
   but doesn't look in subfolders.

   ![The app before a folder is chosen](screenshots/1%20-%20initial.png)

2. **Pick the anime.** The app suggests matches based on the folder. If the right one isn't there,
   enter its name, AniDB URL, or AniDB ID and press **Look up**.

   ![Suggested matches for a folder](screenshots/2%20-%20loaded.png)

3. **Check the new names.** Files that don't seem to belong to the anime start unchecked, and unchecked
   files are never renamed.
4. **Press Rename.** The button stays off while any checked file has a problem, such as an episode
   AniDB doesn't list or a name that's already taken. **Deselect files without a match** unchecks the
   ones with no matching episode.

### Fix episode numbers

Type the right number in a file's **Episode** box. The app then offers to carry the change to the files
below it, by shifting them the same amount or by counting up from the one you edited.

That helps when a second season's files are numbered 13, 14, 15, but AniDB starts the season at 1:
change 13 to 1, then shift the rest by -12.

## Command line

### Set up

There's no download for the command-line version yet, so run it from a copy of this repo. It needs
Node 24; the first line below uses [fnm](https://github.com/Schniz/fnm) to get it.

```sh
fnm use --install-if-missing   # version from .node-version
npm install
(cd packages/cli && npm link)  # puts `anidb-name` on PATH
```

### Usage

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

Before anything is renamed you get a list of `original -> new`. Pick a row to change its episode, then
choose Apply.

## How files are named

Files become `<English title> - <episode> - <episode title>.<ext>` and stay in the same folder. If
AniDB has no official English title, its main title is used, which is usually romaji. Only regular
episodes are supported for now, not openings, endings, or specials.

## Development

Set up Node and install dependencies as in [Set up](#set-up); the `npm link` step is optional.

```sh
npm test              # vitest, all packages
npm run typecheck     # tsc, all packages
npm start             # desktop app, with hot reload
npm run build         # build the desktop app (skipped if nothing changed)
npm run package       # build the Windows installer (see docs/electron.md)
npm run package-mac   # build the macOS .dmg files (needs a Mac)
npm run package-linux # build the Linux AppImage
npm run e2e-test      # build if needed, then drive the real app with Playwright
npm run cli -- <args> # run the CLI without linking
```

npm workspaces:

- `packages/core`: everything that isn't UI.
- `packages/cli`: the `anidb-name` terminal UI.
- `packages/desktop`: the Electron app.

More detail:

- [docs/architecture.md](docs/architecture.md): what belongs in each package and in a store.
- [docs/electron.md](docs/electron.md): the desktop app, building the installers, and releasing.

## AniDB client registration

The AniDB client names in `packages/core/src/services/config.ts` belong to this project. If you fork it or reuse
the code, please register your own client on AniDB (create a project under your account,
then add an HTTP client to it) and put its name there instead. AniDB registers HTTP and UDP
clients separately, and a client only works with the API it was registered for: a UDP client
gets error 302 from the HTTP API. This project uses the HTTP API.

## AniDB etiquette

AniDB bans clients that hammer the API. Anime responses are cached for 24h, and the title dump used
for name search is downloaded at most once a day. Both apps share the cache:

- Windows: `%LOCALAPPDATA%\anidb-namer\Cache`
- macOS: `~/Library/Caches/anidb-namer`
- Linux: `~/.cache/anidb-namer`
