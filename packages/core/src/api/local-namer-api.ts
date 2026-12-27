import { inject, injectable } from "tsyringe";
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
import { AniDbClient } from "../services/anidb-client.ts";
import { AnimeGuesser } from "../services/anime-guesser.ts";
import { CandidateFileLister } from "../services/candidate-file-lister.ts";
import { FileExistence } from "../services/file-existence.ts";
import { RenameExecutor } from "../services/rename-executor.ts";
import { RenamePlanner } from "../services/rename-planner.ts";
import { TitleSearch } from "../services/title-search.ts";
import type { NamerApi } from "./namer-api.ts";

/** `NamerApi` backed directly by the Node-side services (CLI, and Electron's main process). */
@injectable()
export class LocalNamerApi implements NamerApi {
  constructor(
    @inject(AniDbClient) private aniDbClient: AniDbClient,
    @inject(TitleSearch) private titleSearch: TitleSearch,
    @inject(AnimeGuesser) private animeGuesser: AnimeGuesser,
    @inject(CandidateFileLister) private fileLister: CandidateFileLister,
    @inject(RenamePlanner) private planner: RenamePlanner,
    @inject(FileExistence) private fileExistence: FileExistence,
    @inject(RenameExecutor) private executor: RenameExecutor,
  ) {}

  getAnime(aid: number): Promise<Anime> {
    return this.aniDbClient.getAnime(aid);
  }

  async searchTitles(query: string, onProgress?: DownloadProgress): Promise<SearchResult[]> {
    await this.titleSearch.prepare(onProgress);
    return this.titleSearch.search(query);
  }

  guessAnime(folder: string, files: string[], onProgress?: DownloadProgress): Promise<AnimeGuess> {
    return this.animeGuesser.guess(folder, files, onProgress);
  }

  listFolder(folder: string): Promise<string[]> {
    return this.fileLister.list(folder);
  }

  async planFolder(files: string[], anime: Anime, offset: number): Promise<FolderPlan> {
    return this.planner.fromFolder(files, anime, offset);
  }

  async existingPaths(paths: string[]): Promise<string[]> {
    const checks = paths.map((file) => this.fileExistence.exists(file));
    const exists = await Promise.all(checks);
    return paths.filter((_, index) => exists[index]);
  }

  applyRenames(entries: PlanEntry[], anime: Anime, onProgress?: RenameProgress): Promise<RenameResult> {
    return this.executor.apply(entries, anime, onProgress);
  }
}
