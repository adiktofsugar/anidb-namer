import path from "node:path";
import { inject, injectable } from "tsyringe";
import { FILENAME_PARSER_FN, type FilenameParserFn } from "./tokens.ts";

export interface ParsedFilename {
  animeTitle: string | null;
  episode: number | null;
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
    return {
      animeTitle: result?.title ?? null,
      // Regular episodes only for now, so 12.5-style recaps don't count.
      episode: isWholeEpisode ? episode : null,
    };
  }
}
