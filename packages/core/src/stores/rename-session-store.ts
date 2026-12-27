import { compareStructural, type IReactionDisposer, makeAutoObservable, reaction, toJS, when } from "mobx";
import { inject, singleton } from "tsyringe";
import { NAMER_API, type NamerApi } from "../api/namer-api.ts";
import type { Anime, EpisodeRange, PlannedFile, RenameResult } from "../shared/anime.ts";
import { EpisodeOffset } from "../shared/episode-offset.ts";
import { TargetNamer } from "../shared/target-namer.ts";
import { AnimeStore } from "./anime-store.ts";
import { flowAwait } from "./flow-await.ts";

export type PlanProblemKind = "unknown-episode" | "target-exists" | "duplicate-target";

export interface PlanProblem {
  kind: PlanProblemKind;
  message: string;
}

export interface Target {
  /** New filename. */
  name: string;
  /** New full path (forward slashes; see `TargetNamer.samePath`). */
  path: string;
}

/** One row of the plan. Only selected files are checked for problems and renamed. */
export interface SessionEntry extends PlannedFile {
  isSelected: boolean;
  /** The user left this file out, so numbering the files around it shouldn't bring it back. */
  isDeselectedByUser: boolean;
}

/** Ways to carry one file's episode number on to the files below it. */
export interface FillDownOptions {
  /** Added to each filename's own number, or null if that wouldn't change anything. */
  shift: number | null;
  /** The first number when counting up in list order, or null if that's no different from shifting. */
  countFrom: number | null;
}

interface EpisodeAssignment {
  entry: SessionEntry;
  episode: number | null;
}

export interface ApplyProgress {
  done: number;
  total: number;
}

/**
 * The editable rename plan for the anime in `AnimeStore`: which files, which episodes,
 * what they'd be called, what's wrong, and applying it.
 */
@singleton()
export class RenameSessionStore {
  /** The folder being renamed, once `openFolder` has listed it. */
  folder: string | null = null;
  /** Everything in `folder` that could be renamed. Known before there's an anime. */
  folderFiles: string[] = [];
  entries: SessionEntry[] = [];
  /** False until files are loaded, so "nothing loaded" differs from "nothing matched". */
  isLoaded = false;
  /** The anime the episodes were matched against, or null if the user gave them directly. */
  matchedAid: number | null = null;
  offset = 0;
  /** Target paths that already exist on disk; refreshed whenever the targets change. */
  existingTargets: string[] = [];
  checkingTargets = false;
  applyProgress: ApplyProgress | null = null;
  result: RenameResult | null = null;

  /** Makes a reload with unchanged targets re-check them, since the disk may have changed. */
  private planVersion = 0;
  /** Only the newest existence check may update state. */
  private latestTargetCheck = 0;
  private disposeTargetCheck: IReactionDisposer;

  constructor(
    @inject(NAMER_API) private api: NamerApi,
    @inject(AnimeStore) private animeStore: AnimeStore,
    @inject(TargetNamer) private targetNamer: TargetNamer,
    @inject(EpisodeOffset) private episodeOffset: EpisodeOffset,
  ) {
    makeAutoObservable<
      this,
      "api" | "animeStore" | "targetNamer" | "episodeOffset" | "latestTargetCheck" | "disposeTargetCheck"
    >(
      this,
      {
        api: false,
        animeStore: false,
        targetNamer: false,
        episodeOffset: false,
        latestTargetCheck: false,
        disposeTargetCheck: false,
      },
      { autoBind: true },
    );
    this.disposeTargetCheck = reaction(
      () => ({ planVersion: this.planVersion, paths: this.targetPaths }),
      ({ paths }) => this.checkTargets(paths),
      { equals: compareStructural },
    );
  }

  get anime(): Anime | null {
    return this.animeStore.anime;
  }

  /** False after the anime changes: matched episode numbers only fit the anime they came from. */
  get isPlanCurrent(): boolean {
    if (!this.isLoaded || !this.anime) {
      return false;
    }
    return this.matchedAid === null || this.matchedAid === this.anime.aid;
  }

  get selectedEntries(): SessionEntry[] {
    return this.entries.filter((entry) => entry.isSelected);
  }

  get seriesEntries(): SessionEntry[] {
    return this.entries.filter((entry) => entry.matchesSeries);
  }

  /** Files that don't look like this series. */
  get skipped(): string[] {
    const otherEntries = this.entries.filter((entry) => !entry.matchesSeries);
    return otherEntries.map((entry) => entry.source);
  }

  /** Raw episode numbers parsed from this series' filenames, before the offset. */
  get parsedEpisodes(): number[] {
    const parsed = this.seriesEntries.map((entry) => entry.parsedEpisode);
    return parsed.filter((episode) => episode !== null);
  }

  /** True if any of this series' files has an episode the anime has. */
  get anyEpisodeFits(): boolean {
    return this.seriesEntries.some((entry) => this.isKnownEpisode(entry.episode));
  }

  /** One per entry: where it would be renamed to, or null if it's deselected or has no usable episode. */
  get targets(): (Target | null)[] {
    const anime = this.anime;
    return this.entries.map((entry) => {
      if (!anime || !entry.isSelected) {
        return null;
      }
      const path = this.targetNamer.targetPath(entry, anime);
      const name = this.targetNamer.targetName(entry, anime);
      return path === null || name === null ? null : { name, path };
    });
  }

  get targetPaths(): string[] {
    const paths: string[] = [];
    for (const target of this.targets) {
      if (target) {
        paths.push(target.path);
      }
    }
    return paths;
  }

  targetFor(index: number): Target | null {
    return this.targets[index] ?? null;
  }

  /** Problems keyed by source path. */
  get problems(): Map<string, PlanProblem[]> {
    const problems = new Map<string, PlanProblem[]>();
    const addProblem = (source: string, kind: PlanProblemKind, message: string) => {
      const existing = problems.get(source) ?? [];
      existing.push({ kind, message });
      problems.set(source, existing);
    };
    const anime = this.anime;
    if (!anime) {
      return problems;
    }

    const existing = new Set(this.existingTargets);
    const sourcesByTarget = new Map<string, string[]>();
    this.entries.forEach((entry, index) => {
      if (!entry.isSelected || entry.episode === null) {
        return;
      }
      const target = this.targets[index];
      if (!target) {
        const first = anime.episodes[0]?.number;
        const last = anime.episodes.at(-1)?.number;
        addProblem(entry.source, "unknown-episode", `episode ${entry.episode} isn't in AniDB (has ${first}-${last})`);
        return;
      }
      const sources = sourcesByTarget.get(target.path) ?? [];
      sources.push(entry.source);
      sourcesByTarget.set(target.path, sources);

      const renamesToItself = this.targetNamer.samePath(target.path, entry.source);
      if (!renamesToItself && existing.has(target.path)) {
        addProblem(entry.source, "target-exists", "a file with the new name already exists");
      }
    });

    for (const sources of sourcesByTarget.values()) {
      if (sources.length > 1) {
        for (const source of sources) {
          addProblem(source, "duplicate-target", "another file is being renamed to the same name");
        }
      }
    }
    return problems;
  }

  get hasDuplicates(): boolean {
    for (const entryProblems of this.problems.values()) {
      if (entryProblems.some((problem) => problem.kind === "duplicate-target")) {
        return true;
      }
    }
    return false;
  }

  get canApply(): boolean {
    const anyTarget = this.targetPaths.length > 0;
    return this.isPlanCurrent && anyTarget && !this.hasDuplicates;
  }

  /** Every selected file has a new name and nothing is wrong, so the plan needs no fixing by hand. */
  get isExactMatch(): boolean {
    const everyFileHasTarget = this.targetPaths.length === this.selectedEntries.length;
    const hasNoProblems = this.problems.size === 0;
    return this.canApply && everyFileHasTarget && hasNoProblems && !this.checkingTargets;
  }

  /** An --ep-offset that would fit the parsed numbers to AniDB's, when no offset is set. */
  get offsetSuggestion(): number | null {
    if (!this.anime || this.offset !== 0) {
      return null;
    }
    return this.episodeOffset.suggest(this.parsedEpisodes, this.anime);
  }

  /** Lists a folder. Doesn't need the anime yet; `loadFolder` does the matching. */
  *openFolder(folder: string) {
    const files = yield* flowAwait(this.api.listFolder(folder));
    this.clearPlan();
    this.folder = folder;
    this.folderFiles = files;
  }

  /**
   * Match a folder's files against the current anime. If no episode fits, the numbers are probably
   * from another season, so nothing is selected until the user corrects them.
   */
  *loadFolder(folder: string, offset: number) {
    const anime = this.requireAnime();
    const plainAnime = toJS(anime);
    // If loading fails, the old plan's paths may be stale, so it mustn't stay usable.
    this.clearPlan();
    const files = yield* flowAwait(this.api.listFolder(folder));
    const plan = yield* flowAwait(this.api.planFolder(files, plainAnime, offset));
    this.folder = folder;
    this.folderFiles = files;
    this.replacePlan(plan.files, offset, plainAnime.aid);
    if (this.anyEpisodeFits) {
      this.selectSeries();
    }
  }

  /** One file as one episode. Doesn't need the anime yet. */
  loadSingle(file: string, episode: number): void {
    this.replacePlan([givenEpisode(file, episode)], 0, null);
    this.selectSeries();
  }

  /** Gives the range to the files in the order given. Doesn't need the anime yet. */
  loadRange(files: string[], range: EpisodeRange): void {
    const rangeLength = range.end - range.start + 1;
    if (files.length !== rangeLength) {
      throw new Error(
        `Episodes ${range.start}-${range.end} is ${rangeLength} episodes, but there are ${files.length} files`,
      );
    }
    const plannedFiles = files.map((file, index) => givenEpisode(file, range.start + index));
    this.replacePlan(plannedFiles, 0, null);
    this.selectSeries();
  }

  /** An episode the anime has also selects the file. */
  setEpisode(index: number, episode: number | null): void {
    const entry = this.entries[index];
    if (entry) {
      this.assignEpisodes([{ entry, episode }]);
    }
  }

  setSelected(index: number, isSelected: boolean): void {
    const entry = this.entries[index];
    if (entry) {
      entry.isSelected = isSelected;
      entry.isDeselectedByUser = !isSelected;
    }
  }

  /** Selects every file that looks like this series, whether or not its episode fits. */
  selectSeries(): void {
    for (const entry of this.seriesEntries) {
      entry.isSelected = true;
    }
  }

  /** Leaves out the selected files that have no episode in the anime. */
  deselectUnmatched(): void {
    this.entries.forEach((entry, index) => {
      if (entry.isSelected && !this.isKnownEpisode(entry.episode)) {
        this.setSelected(index, false);
      }
    });
  }

  fillDownOptions(index: number): FillDownOptions {
    const entry = this.entries[index];
    const shifted = this.shiftedBelow(index);
    const counted = this.countedBelow(index);
    const shiftChanges = shifted.some(changesEpisode);
    const countChanges = counted.some(changesEpisode);

    // Files without a number of their own (an NCED, say) don't make counting a useful alternative.
    const countedByEntry = new Map(counted.map((assignment) => [assignment.entry, assignment.episode]));
    const countMatchesShift =
      shifted.length > 0 && shifted.every(({ entry, episode }) => countedByEntry.get(entry) === episode);

    const episode = entry?.episode ?? null;
    const parsedEpisode = entry?.parsedEpisode ?? null;
    const shift = episode !== null && parsedEpisode !== null && shiftChanges ? episode - parsedEpisode : null;
    const countFrom = episode !== null && countChanges && !countMatchesShift ? episode + 1 : null;
    return { shift, countFrom };
  }

  /** Moves the files below by as much as this one was moved from its filename's number. */
  shiftFollowing(index: number): void {
    this.assignEpisodes(this.shiftedBelow(index));
  }

  /** Counts up from this file's episode in list order, ignoring the numbers in the filenames. */
  countFollowing(index: number): void {
    this.assignEpisodes(this.countedBelow(index));
  }

  *apply() {
    const anime = this.requireAnime();
    if (!this.isPlanCurrent) {
      throw new Error("The files haven't been matched to this anime; load them again");
    }
    const plainEntries = this.selectedEntries.map((entry) => ({ source: entry.source, episode: entry.episode }));
    const plainAnime = toJS(anime);
    this.applyProgress = { done: 0, total: plainEntries.length };
    const result = yield* flowAwait(this.api.applyRenames(plainEntries, plainAnime, this.setApplyProgress));
    this.result = result;
    const newPaths = new Map(result.renamed.map(({ from, to }) => [from, to]));
    this.folderFiles = this.folderFiles.map((file) => newPaths.get(file) ?? file);
    return result;
  }

  setApplyProgress(done: number, total: number): void {
    this.applyProgress = { done, total };
  }

  /** Resolves once the latest target-existence check has finished. */
  whenTargetsChecked(): Promise<void> {
    return when(() => !this.checkingTargets);
  }

  *checkTargets(paths: string[]) {
    this.latestTargetCheck += 1;
    const checkId = this.latestTargetCheck;
    this.checkingTargets = true;
    let existing: string[] = [];
    try {
      existing = yield* flowAwait(this.api.existingPaths(paths));
    } catch {
      // Can't tell what exists; renaming still never overwrites, so carry on.
    }
    if (checkId === this.latestTargetCheck) {
      this.existingTargets = existing;
      this.checkingTargets = false;
    }
  }

  dispose(): void {
    this.disposeTargetCheck();
  }

  private clearPlan(): void {
    this.replacePlan([], 0, null);
    this.isLoaded = false;
  }

  private isKnownEpisode(episode: number | null): boolean {
    const knownEpisodes = this.anime?.episodes ?? [];
    return knownEpisodes.some((known) => known.number === episode);
  }

  private assignEpisodes(assignments: EpisodeAssignment[]): void {
    for (const { entry, episode } of assignments) {
      entry.episode = episode;
      if (this.isKnownEpisode(episode)) {
        entry.isSelected = true;
        entry.isDeselectedByUser = false;
      }
    }
  }

  private entriesBelow(index: number): SessionEntry[] {
    const below = this.entries.slice(index + 1);
    return below.filter((entry) => entry.isSelected || (entry.matchesSeries && !entry.isDeselectedByUser));
  }

  private shiftedBelow(index: number): EpisodeAssignment[] {
    const edited = this.entries[index];
    if (!edited || edited.episode === null || edited.parsedEpisode === null) {
      return [];
    }
    // Relative to the filenames' numbers, not the current ones, so shifting twice is harmless.
    const offset = edited.parsedEpisode - edited.episode;
    const assignments: EpisodeAssignment[] = [];
    for (const entry of this.entriesBelow(index)) {
      if (entry.parsedEpisode !== null) {
        const episode = this.episodeOffset.apply(entry.parsedEpisode, offset);
        assignments.push({ entry, episode });
      }
    }
    return assignments;
  }

  private countedBelow(index: number): EpisodeAssignment[] {
    const firstEpisode = this.entries[index]?.episode ?? null;
    if (firstEpisode === null) {
      return [];
    }
    const below = this.entriesBelow(index);
    return below.map((entry, position) => ({ entry, episode: firstEpisode + 1 + position }));
  }

  /** Nothing starts out selected. */
  private replacePlan(files: PlannedFile[], offset: number, matchedAid: number | null): void {
    this.isLoaded = true;
    this.matchedAid = matchedAid;
    this.entries = files.map((file) => ({ ...file, isSelected: false, isDeselectedByUser: false }));
    this.offset = offset;
    this.planVersion += 1;
    this.existingTargets = [];
    this.applyProgress = null;
    this.result = null;
  }

  private requireAnime(): Anime {
    if (!this.anime) {
      throw new Error("No anime chosen yet");
    }
    return this.anime;
  }
}

function changesEpisode({ entry, episode }: EpisodeAssignment): boolean {
  return entry.episode !== episode;
}

function givenEpisode(file: string, episode: number): PlannedFile {
  return { source: file, parsedEpisode: null, episode, matchesSeries: true };
}
