import path from "node:path";
import { injectable } from "tsyringe";
import type { Anime } from "../shared/anime.ts";
import type { ParsedFilename } from "./filename-parser.ts";

/** Normalized titles shorter than this are too likely to match by accident. */
const MIN_MATCH_LENGTH = 3;

/** Decides whether a file belongs to the anime, by comparing titles. */
@injectable()
export class SeriesMatcher {
  /** NFKD, strip diacritics, lowercase, drop everything that isn't a letter or digit. */
  normalize(text: string): string {
    const decomposed = text.normalize("NFKD");
    const withoutDiacritics = decomposed.replace(/\p{M}/gu, "");
    const lower = withoutDiacritics.toLowerCase();
    return lower.replace(/[^\p{L}\p{N}]/gu, "");
  }

  /**
   * True if the filename contains any of the anime's titles, or the title parsed from
   * the filename is part of one of them (e.g. "jobless reincarnation" inside
   * "Mushoku Tensei: Jobless Reincarnation Season 2").
   */
  matches(file: string, parsed: ParsedFilename, anime: Anime): boolean {
    const normalizedFilename = this.normalize(path.basename(file));
    const parsedTitle = parsed.animeTitle ? this.normalize(parsed.animeTitle) : "";
    const parsedTitleUsable = parsedTitle.length >= MIN_MATCH_LENGTH;

    for (const title of anime.titles) {
      const normalizedTitle = this.normalize(title);
      if (normalizedTitle.length < MIN_MATCH_LENGTH) {
        continue;
      }
      if (normalizedFilename.includes(normalizedTitle)) {
        return true;
      }
      if (parsedTitleUsable && normalizedTitle.includes(parsedTitle)) {
        return true;
      }
    }
    return false;
  }
}
