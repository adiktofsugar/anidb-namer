import { inject, injectable } from "tsyringe";
import type { Anime, FolderPlan } from "../shared/anime.ts";
import { EpisodeOffset } from "../shared/episode-offset.ts";
import { FilenameParser } from "./filename-parser.ts";
import { SeriesMatcher } from "./series-matcher.ts";

/** Matches a folder's files to an anime: which belong to it, and which episode each is. */
@injectable()
export class RenamePlanner {
  constructor(
    @inject(FilenameParser) private filenameParser: FilenameParser,
    @inject(SeriesMatcher) private seriesMatcher: SeriesMatcher,
    @inject(EpisodeOffset) private episodeOffset: EpisodeOffset,
  ) {}

  fromFolder(files: string[], anime: Anime, offset: number): FolderPlan {
    const plan: FolderPlan = { entries: [], skipped: [], parsedEpisodes: [] };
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
}
