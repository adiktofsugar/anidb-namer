import path from "pathe";
import sanitizeFilename from "sanitize-filename";
import { injectable } from "tsyringe";
import type { Anime, PlanEntry } from "./anime.ts";

/**
 * Works out what a file should be called: `<series> - <ep> - <episode title>.<ext>`.
 * Uses `pathe` rather than `node:path` so it also runs in a browser renderer. pathe
 * always returns forward slashes, so compare paths with `samePath`.
 */
@injectable()
export class TargetNamer {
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

  /** Full new path (same folder as the source), or null if there's no target name. */
  targetPath(entry: PlanEntry, anime: Anime): string | null {
    const name = this.targetName(entry, anime);
    if (name === null) {
      return null;
    }
    return path.join(path.dirname(entry.source), name);
  }

  samePath(a: string, b: string): boolean {
    return path.normalize(a) === path.normalize(b);
  }
}
