import { compareStructural, type IReactionDisposer, makeAutoObservable, reaction, toJS, when } from "mobx";
import { inject, singleton } from "tsyringe";
import { NAMER_API, type NamerApi } from "../api/namer-api.ts";
import type { Anime, EpisodeRange, PlanEntry, RenameResult } from "../shared/anime.ts";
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
  entries: PlanEntry[] = [];
  /** False until files are loaded, so "nothing loaded" differs from "nothing matched". */
  isLoaded = false;
  /** The anime the episodes were matched against, or null if the user gave them directly. */
  matchedAid: number | null = null;
  /** Files left out because they didn't look like this series. */
  skipped: string[] = [];
  /** Raw episode numbers parsed from filenames, before the offset. */
  parsedEpisodes: number[] = [];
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

  /** One per entry: where it would be renamed to, or null if it has no usable episode. */
  get targets(): (Target | null)[] {
    const anime = this.anime;
    return this.entries.map((entry) => {
      if (!anime) {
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
      if (entry.episode === null) {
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

  /** Every file has a new name and nothing is wrong, so the plan needs no fixing by hand. */
  get isExactMatch(): boolean {
    const everyFileHasTarget = this.targets.every((target) => target !== null);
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

  /** Match a folder's files against the current anime. */
  *loadFolder(folder: string, offset: number) {
    const anime = this.requireAnime();
    const plainAnime = toJS(anime);
    // If loading fails, the old plan's paths may be stale, so it mustn't stay usable.
    this.clearPlan();
    const files = yield* flowAwait(this.api.listFolder(folder));
    const plan = yield* flowAwait(this.api.planFolder(files, plainAnime, offset));
    this.replacePlan(plan.entries, plan.skipped, plan.parsedEpisodes, offset, plainAnime.aid);
  }

  /** One file as one episode. Doesn't need the anime yet. */
  loadSingle(file: string, episode: number): void {
    this.replacePlan([{ source: file, episode }], [], [], 0, null);
  }

  /** Gives the range to the files in the order given. Doesn't need the anime yet. */
  loadRange(files: string[], range: EpisodeRange): void {
    const rangeLength = range.end - range.start + 1;
    if (files.length !== rangeLength) {
      throw new Error(
        `Episodes ${range.start}-${range.end} is ${rangeLength} episodes, but there are ${files.length} files`,
      );
    }
    const entries = files.map((file, index) => ({ source: file, episode: range.start + index }));
    this.replacePlan(entries, [], [], 0, null);
  }

  /** null leaves the file out. */
  setEpisode(index: number, episode: number | null): void {
    const entry = this.entries[index];
    if (entry) {
      entry.episode = episode;
    }
  }

  *apply() {
    const anime = this.requireAnime();
    if (!this.isPlanCurrent) {
      throw new Error("The files haven't been matched to this anime; load them again");
    }
    const plainEntries = this.entries.map((entry) => ({ source: entry.source, episode: entry.episode }));
    const plainAnime = toJS(anime);
    this.applyProgress = { done: 0, total: plainEntries.length };
    const result = yield* flowAwait(this.api.applyRenames(plainEntries, plainAnime, this.setApplyProgress));
    this.result = result;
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
    this.replacePlan([], [], [], 0, null);
    this.isLoaded = false;
  }

  private replacePlan(
    entries: PlanEntry[],
    skipped: string[],
    parsedEpisodes: number[],
    offset: number,
    matchedAid: number | null,
  ): void {
    this.isLoaded = true;
    this.matchedAid = matchedAid;
    this.entries = entries;
    this.skipped = skipped;
    this.parsedEpisodes = parsedEpisodes;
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
