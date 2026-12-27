# Renaming non-regular files (openings, endings, specials, trailers)

## Context

Files are matched only to AniDB's regular episodes, so NCOPs and NCEDs can't be renamed. Deciding a
file's type from anitomy's `type` alone is unreliable: it only says a word like "Ending" appears
somewhere in the name. For now only NCOP and NCED are treated as credits, and they're left unmatched.
Everything else counts as regular, so `OP1.mkv` and `PV1.mkv` are taken for episode 1.

Goals: get the type right in normal cases, rename credits, and **always leave a way to fix a wrong
type**.

## Behavior

### Deciding the type

A file is regular unless **both** are true:

1. Its parsed title ends with a type keyword: `MyAnime - NCOP`, but not `MyAnime` from
   `MyAnime - 10 - The Ending.mkv`.
2. Its parsed title isn't part of one of the anime's titles. So `The Ending - 01.mkv` is regular for an
   anime called "The Ending", while `The Ending - OP1.mkv` is still a credit.

Keywords: OP, NCOP, Opening, ED, NCED, Ending are credits; PV and Preview are trailers. OVA, SP, and
Special stay regular, since those are often AniDB entries of their own.

### Matching credits

AniDB numbers openings and endings in one list (C1 Opening, C2 Ending), so `NCED1` isn't C1. Match by
AniDB's title instead ("Opening", "Ending 2", "Ending 1a"):

- File has a number: the one entry of that kind with that number. An entry without a number is 1.
- File has no number: the only entry of that kind.
- Anything else, such as `NCED1` with both "Ending 1a" and "Ending 1b": left blank for the user.

Specials and trailers start blank, because their filename numbers often differ from AniDB's (in
Goblin Slayer II, "PV 1" is T2).

New names use AniDB's number: `MyAnime - C1 - Opening.mkv`.

### Desktop

```
 Regular episodes (12)                                              [...]
 [x] MyAnime_01.mkv      [ 1 ]               MyAnime - 01 - Title.mkv   [...]
 Credits (2)                                                        [...]
 [x] MyAnime_NCOP.mkv    [C1 - Opening  v]   MyAnime - C1 - Opening.mkv [...]
 [x] MyAnime_NCED.mkv    [Choose...     v]   ! No matching episode      [...]
```

- The list is grouped by type. Headings appear only when there's more than one group.
- Each row's [...] menu has **Move to** Regular episodes / Credits / Specials / ..., listing the types
  this anime has, and always Regular. The heading's menu moves the whole group, for when a whole
  series is wrong.
- Regular episodes keep the number box. Other groups get a dropdown of that type's AniDB episodes, so
  nobody needs to know the numbers.
- Moving to Regular uses the number from the filename. Moving anywhere else leaves the episode blank.
- Fill-down applies only within the edited file's group.
- "Nothing starts checked if no episode fits" now looks only at, and applies only to, regular files.

### CLI

`--ep-type=<regular|specials|credits|trailers|parodies|other>` means "these files are this type":

- Alone, it takes a folder or a list of files: `anidb-name <url> OP.mkv ED.mkv --ep-type=credits`.
  Credits are matched as above; blanks are filled in during review. Files named directly are included
  even if they don't look like this series.
- With `--ep` / `--eps`, the numbers count within that type: `--eps 1-2 --ep-type=credits` is C1, C2.
- `--ep-offset` with any type except `regular` is a usage error.

In review, a non-regular file's episode is picked from a list of that type's episodes.

## Core changes (`packages/core`)

- **`shared/episode-type.ts`**: add AniDB's prefixes (C, S, T, P, O) and one set of plural names, used by
  both the desktop headings and the `--ep-type` values. Add `episodeLabel(type, number)`.
- **`shared/anime.ts`**: `Episode` and `PlanEntry` gain a type. `Anime.episodes` holds every type, with an
  `episodesOfType(anime, type)` function. Everything that assumes regular episodes switches to it:
  `EpisodeOffset.suggest`, padding in `TargetNamer`, the range messages in the store, CLI, and `App.svelte`.
- **`services/anidb-client.ts`**: keep all types, parsing `C1`-style numbers. The disk cache holds the raw
  response, so existing caches still work.
- **`services/filename-parser.ts`**: go back to only parsing: title, number, and anitomy's keyword.
  `EPISODE_TYPE_BY_KEYWORD` and `toEpisodeType` move out, because the decision needs the anime.
- **New `services/episode-classifier.ts`** (the two type rules) and **`services/credit-matcher.ts`**.
  Reuse the title comparison in `SeriesMatcher`, split into its own method.
- **`services/rename-planner.ts`, `NamerApi.planFolder`**: take `{ offset, episodeType? }`; a given type
  skips the classifier. Update the IPC types and handlers to match.
- **`stores/rename-session-store.ts`**: `setEpisodeType(indexes, type)`; known-episode checks, problems, and
  fill-down respect the type; `loadSingle` / `loadRange` take a type.

## Desktop and CLI files

- `FileList.svelte`: groups and the episode dropdown. New `MoveMenu.svelte`, using the browser's popover
  support, so no UI library. `file-row.ts` builds the groups.
- `args-parser.ts`, `cli.ts`, `review-prompt.ts`, and the usage text in `README.md`.

## Docs

`docs/architecture.md`: how the type is decided, and that every guess must be fixable in both apps.
Delete this file when it's done. `todos/electron.md`: add matching trailers and specials automatically as low priority.

## Verification

1. Unit tests:
   - Classifier: every filename discussed, including `MyAnime_NCOP`, `OP1`, `10 - The Ending`, `10 - PV`,
     `The Ending - 01`, and `The Ending - OP1`.
   - Credit matcher, using the real title patterns above, including the ambiguous 1a/1b case.
   - Store: moving to Regular restores the filename's number; fill-down stays in its group; C1 and
     episode 1 aren't duplicates.
   - `--ep-type` parsing, alone and with `--ep`, `--eps`, and `--ep-offset`.
2. E2e: a folder with episodes, an NCOP, and an NCED renames all of them; a file moved from Credits to
   Regular is renamed as that regular episode.
3. Run the CLI on throwaway files with `--ep-type=credits`.
4. `npm test`, `npm run typecheck`, and `npm run e2e-test`, run in parallel.
5. Screenshots of the groups and the open menu, in light, dark, and a narrow window.
