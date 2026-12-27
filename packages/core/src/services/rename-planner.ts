import { inject, injectable } from "tsyringe";
import type { Anime, FolderPlan, PlannedFile } from "../shared/anime.ts";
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
    const plannedFiles = files.map((file) => this.planFile(file, anime, offset));
    return { files: plannedFiles };
  }

  private planFile(file: string, anime: Anime, offset: number): PlannedFile {
    const parsed = this.filenameParser.parse(file);
    const matchesSeries = this.seriesMatcher.matches(file, parsed, anime);
    // `Anime` only has regular episodes, so another type's number would match the wrong one.
    const parsedEpisode = parsed.episodeType === "regular" ? parsed.episode : null;
    const episode = parsedEpisode === null ? null : this.episodeOffset.apply(parsedEpisode, offset);
    return { source: file, parsedEpisode, episode, matchesSeries };
  }
}
