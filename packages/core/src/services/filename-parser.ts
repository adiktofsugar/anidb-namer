import path from "node:path";
import { inject, injectable } from "tsyringe";
import type { EpisodeType } from "../shared/episode-type.ts";
import { FILENAME_PARSER_FN, type FilenameParserFn } from "./tokens.ts";

export interface ParsedFilename {
  animeTitle: string | null;
  /** Counted within `episodeType`: NCOP1 is credit 1, not regular episode 1. */
  episode: number | null;
  episodeType: EpisodeType;
  season: number | null;
  year: number | null;
}

/**
 * Only keywords that never turn up in a regular episode's title, as "Ending" or "PV" can. Anything
 * doubtful counts as regular, so a real episode doesn't lose its number.
 */
const EPISODE_TYPE_BY_KEYWORD = new Map<string, EpisodeType>([
  ["NCOP", "credit"],
  ["NCED", "credit"],
]);

/** Converts anitomy's type, which is whatever keyword the filename used, to AniDB's. */
function toEpisodeType(anitomyType: string | undefined): EpisodeType {
  const keyword = anitomyType?.toUpperCase() ?? "";
  return EPISODE_TYPE_BY_KEYWORD.get(keyword) ?? "regular";
}

/** Pulls the series title and episode number out of a release filename (via anitomy). */
@injectable()
export class FilenameParser {
  constructor(@inject(FILENAME_PARSER_FN) private parseFn: FilenameParserFn) {}

  parse(file: string): ParsedFilename {
    const filename = path.basename(file);
    const result = this.parseFn(filename);
    const episode = result?.episode.number;
    const isWholeEpisode = episode !== undefined && Number.isInteger(episode);
    const season = Number(result?.season);
    return {
      animeTitle: result?.title ?? null,
      // AniDB numbers episodes in whole numbers, so 12.5-style recaps don't count.
      episode: isWholeEpisode ? episode : null,
      episodeType: toEpisodeType(result?.type),
      season: Number.isInteger(season) ? season : null,
      year: result?.year ?? null,
    };
  }
}
