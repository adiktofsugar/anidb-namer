import type {
  Anime,
  AnimeGuess,
  DownloadProgress,
  FolderPlan,
  PlanEntry,
  RenameProgress,
  RenameResult,
  SearchResult,
} from "../shared/anime.ts";

/**
 * Everything the stores need from the outside world (AniDB, the file system).
 *
 * Inputs and outputs are plain JSON, so the desktop app can implement this over IPC
 * (renderer → main) while the CLI calls the services directly via `LocalNamerApi`.
 * Keep this file free of `node:*` imports: the renderer imports it.
 */
export interface NamerApi {
  getAnime(aid: number): Promise<Anime>;
  searchTitles(query: string, onProgress?: DownloadProgress): Promise<SearchResult[]>;
  /** Which anime a folder is probably for, going by the names of its files and the folder. */
  guessAnime(folder: string, files: string[], onProgress?: DownloadProgress): Promise<AnimeGuess>;
  /** Video and subtitle files directly inside the folder, in natural order. */
  listFolder(folder: string): Promise<string[]>;
  planFolder(files: string[], anime: Anime, offset: number): Promise<FolderPlan>;
  /** The subset of `paths` that exist on disk. */
  existingPaths(paths: string[]): Promise<string[]>;
  applyRenames(entries: PlanEntry[], anime: Anime, onProgress?: RenameProgress): Promise<RenameResult>;
}

export const NAMER_API = Symbol("NAMER_API");
