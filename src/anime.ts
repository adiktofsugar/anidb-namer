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
