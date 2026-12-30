# Electron desktop app

Goal: a GUI for anidb-namer that shares `@anidb-namer/core` (services, `NamerApi`, MobX
stores) with the CLI. The terminal UI was good enough to prove the idea; real editing
(the `original -> new` list, search, fixing episodes) wants a proper window.

Decisions and lasting facts are in `docs/architecture.md` and `docs/electron.md`.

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
5. Editable output pattern: see below.
6. Season names without a hardcoded list of spellings: see below.

## Output pattern

New names are always `<English title> - <ep> - <episode title>`. Let the user change that with a
pattern such as `{name} - {ep} - {title}`.

- Desktop: a text box showing the current pattern, with autocomplete for the tokens. The new names in
  the file list update as it's edited.
- CLI: an `--output-pattern <pattern>` option.
- Remember the last pattern, so it doesn't have to be entered every time. Save it in the user's config
  folder (`envPaths(...).config`), not the cache folder, which people expect to be safe to delete.
- `TargetNamer` is the only place names are built, so both apps get it from there. The extension is
  always kept and isn't part of the pattern.

To decide:

- Which tokens: at least the anime's name, episode number, and episode title. Maybe the main (romaji)
  title, season, and year.
- Whether the CLI uses the pattern saved by the desktop app, and whether `--output-pattern` saves one.
- What happens to the separator when a token is empty. An episode without a title currently drops the
  last ` - `.
- A pattern without `{ep}` gives every file the same name. The duplicate check blocks that, but the
  pattern box should say why.

## Season names

`AnimeGuesser` looks for exact titles by spelling the season out as `S2`, `Season 2`, and `2`
(`titleVariants`), so AniDB titles written any other way, such as "2nd Season", are left to fuzzy search,
which often ranks season 1 first.

Idea: parse both sides instead of guessing spellings. anitomy already reads "S2", "Season 2",
"2nd Season", and "Second Season" as season 2, so AniDB's titles could go through it too, and be
compared by base title and season number.

- anitomy doesn't see a season in "Part 2", "II", or a bare "2". The exact comparison has to stay for
  those, or they need rules of their own.
- It sometimes leaves the season in the title: `[G] Show S2 - 01.mkv` gives "Show S2" and season 2.
  `TRAILING_SEASON` works around that.
- It cuts some bare titles short ("Attack on Titan"), so parsed titles should add to the exact
  comparison, not replace it.
- Check how long parsing the whole title dump takes. It may need to be limited to likely titles.
