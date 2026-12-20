import path from "node:path";
import sanitizeFilename from "sanitize-filename";
import { inject, injectable } from "tsyringe";
import type { Anime, EpisodeRange, PlanEntry } from "./anime.ts";
import { EpisodeOffset } from "./episode-offset.ts";
import { FileExistence } from "./file-existence.ts";
import { FilenameParser } from "./filename-parser.ts";
import { SeriesMatcher } from "./series-matcher.ts";

export interface Plan {
  entries: PlanEntry[];
  /** Files left out because they didn't look like this series. */
  skipped: string[];
  /** Raw episode numbers parsed from filenames, before any offset (for the offset hint). */
  parsedEpisodes: number[];
}

export interface PlanProblem {
  kind: "unknown-episode" | "target-exists" | "duplicate-target";
  message: string;
}

/** Problems keyed by source path. */
export type PlanProblems = Map<string, PlanProblem[]>;

/** Builds rename plans and works out what each file should be called. */
@injectable()
export class RenamePlanner {
  constructor(
    @inject(FilenameParser) private filenameParser: FilenameParser,
    @inject(SeriesMatcher) private seriesMatcher: SeriesMatcher,
    @inject(EpisodeOffset) private episodeOffset: EpisodeOffset,
    @inject(FileExistence) private fileExistence: FileExistence,
  ) {}

  fromFolder(files: string[], anime: Anime, offset: number): Plan {
    const plan: Plan = { entries: [], skipped: [], parsedEpisodes: [] };
    for (const file of files) {
      const parsed = this.filenameParser.parse(file);
      const isThisSeries = this.seriesMatcher.matches(file, parsed, anime);
      if (!isThisSeries) {
        plan.skipped.push(file);
        continue;
      }
      let episode: number | null = null;
      if (parsed.episode !== null) {
        plan.parsedEpisodes.push(parsed.episode);
        episode = this.episodeOffset.apply(parsed.episode, offset);
      }
      plan.entries.push({ source: file, episode });
    }
    return plan;
  }

  fromSingle(file: string, episode: number): Plan {
    const entry = { source: file, episode };
    return { entries: [entry], skipped: [], parsedEpisodes: [] };
  }

  /** Assigns the range to the files in the order given. */
  fromRange(files: string[], range: EpisodeRange): Plan {
    const rangeLength = range.end - range.start + 1;
    if (files.length !== rangeLength) {
      throw new Error(
        `Episodes ${range.start}-${range.end} is ${rangeLength} episodes, but there are ${files.length} files`,
      );
    }
    const entries = files.map((file, index) => ({ source: file, episode: range.start + index }));
    return { entries, skipped: [], parsedEpisodes: [] };
  }

  /** New filename (no directory), or null if the entry has no episode the anime knows about. */
  targetName(entry: PlanEntry, anime: Anime): string | null {
    if (entry.episode === null) {
      return null;
    }
    const episode = anime.episodes.find((e) => e.number === entry.episode);
    if (!episode) {
      return null;
    }
    const lastEpisodeNumber = anime.episodes.at(-1)?.number ?? 0;
    const padWidth = Math.max(2, String(lastEpisodeNumber).length);
    const paddedNumber = String(episode.number).padStart(padWidth, "0");
    const extension = path.extname(entry.source);

    const parts = [anime.displayTitle, paddedNumber];
    if (episode.title) {
      parts.push(episode.title);
    }
    const name = `${parts.join(" - ")}${extension}`;
    return sanitizeFilename(name, { replacement: "" });
  }

  async findProblems(entries: PlanEntry[], anime: Anime): Promise<PlanProblems> {
    const problems: PlanProblems = new Map();
    const addProblem = (source: string, kind: PlanProblem["kind"], message: string) => {
      const existing = problems.get(source) ?? [];
      existing.push({ kind, message });
      problems.set(source, existing);
    };

    const sourcesByTarget = new Map<string, string[]>();
    for (const entry of entries) {
      if (entry.episode === null) {
        continue;
      }
      const target = this.targetName(entry, anime);
      if (target === null) {
        const first = anime.episodes[0]?.number;
        const last = anime.episodes.at(-1)?.number;
        addProblem(entry.source, "unknown-episode", `episode ${entry.episode} isn't in AniDB (has ${first}-${last})`);
        continue;
      }
      const targetPath = path.join(path.dirname(entry.source), target);
      const sources = sourcesByTarget.get(targetPath) ?? [];
      sources.push(entry.source);
      sourcesByTarget.set(targetPath, sources);

      const renamesToItself = targetPath === entry.source;
      if (!renamesToItself && (await this.fileExistence.exists(targetPath))) {
        addProblem(entry.source, "target-exists", "a file with the new name already exists");
      }
    }

    for (const sources of sourcesByTarget.values()) {
      if (sources.length > 1) {
        for (const source of sources) {
          addProblem(source, "duplicate-target", "another file is being renamed to the same name");
        }
      }
    }
    return problems;
  }

}
