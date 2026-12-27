import { injectable } from "tsyringe";
import type { Anime } from "./anime.ts";

/** Converts absolute episode numbers in filenames to the anime's own numbering. */
@injectable()
export class EpisodeOffset {
  apply(parsed: number, offset: number): number | null {
    const shifted = parsed - offset;
    return shifted >= 1 ? shifted : null;
  }

  /**
   * If none of the parsed numbers fit the anime's episodes, suggest the offset that would
   * make the smallest one episode 1. Returns null when no offset seems needed.
   */
  suggest(parsedEpisodes: number[], anime: Anime): number | null {
    if (parsedEpisodes.length === 0 || anime.episodes.length === 0) {
      return null;
    }
    const knownNumbers = new Set(anime.episodes.map((e) => e.number));
    const anyInRange = parsedEpisodes.some((ep) => knownNumbers.has(ep));
    if (anyInRange) {
      return null;
    }
    const smallest = Math.min(...parsedEpisodes);
    const suggestion = smallest - 1;
    return suggestion > 0 ? suggestion : null;
  }
}
