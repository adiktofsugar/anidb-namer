/** Plain data types shared across the app. */

export interface Episode {
  number: number;
  title: string;
}

export interface Anime {
  aid: number;
  /** Official English title, falling back to the main title. Used in new filenames. */
  displayTitle: string;
  /** Every known title (all languages, synonyms, short names). Used for matching files. */
  titles: string[];
  /** Regular episodes only, sorted by number. */
  episodes: Episode[];
}

export interface PlanEntry {
  /** Absolute path of the file to rename. */
  source: string;
  /** AniDB episode number, or null when unknown / excluded. */
  episode: number | null;
}

export interface EpisodeRange {
  start: number;
  end: number;
}

/** Result of matching a folder's files against an anime. */
export interface FolderPlan {
  entries: PlanEntry[];
  /** Files left out because they didn't look like this series. */
  skipped: string[];
  /** Raw episode numbers parsed from filenames, before any offset (for the offset hint). */
  parsedEpisodes: number[];
}

export interface SearchResult {
  aid: number;
  /** The anime's main title. */
  mainTitle: string;
  /** The title that matched the query (may equal mainTitle). */
  matchedTitle: string;
}

export interface RenameResult {
  renamed: { from: string; to: string }[];
  skipped: { file: string; reason: string }[];
}

/** Bytes received so far, and the total if the server told us. */
export type DownloadProgress = (received: number, total: number | null) => void;

/** Files processed so far, out of total. */
export type RenameProgress = (done: number, total: number) => void;
