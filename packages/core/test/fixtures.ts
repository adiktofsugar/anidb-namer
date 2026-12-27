import { parse as parseFilename } from "anitomy";
import { container, type DependencyContainer } from "tsyringe";
import { NAMER_API, type NamerApi } from "../src/api/namer-api.ts";
import { FilenameParser } from "../src/services/filename-parser.ts";
import { RenamePlanner } from "../src/services/rename-planner.ts";
import { SeriesMatcher } from "../src/services/series-matcher.ts";
import type { Anime, FolderPlan, PlanEntry, RenameResult, SearchResult } from "../src/shared/anime.ts";
import { EpisodeOffset } from "../src/shared/episode-offset.ts";
import { TargetNamer } from "../src/shared/target-namer.ts";

export const frieren: Anime = {
  aid: 17617,
  displayTitle: "Frieren: Beyond Journey's End",
  titles: ["Sousou no Frieren", "Frieren: Beyond Journey's End", "葬送のフリーレン", "Frieren"],
  episodes: Array.from({ length: 28 }, (_, i) => ({ number: i + 1, title: `Episode ${i + 1}` })),
};

export const joblessS2: Anime = {
  aid: 16935,
  displayTitle: "Mushoku Tensei: Jobless Reincarnation Season 2",
  titles: ["Mushoku Tensei II: Isekai Ittara Honki Dasu", "Mushoku Tensei: Jobless Reincarnation Season 2"],
  episodes: Array.from({ length: 12 }, (_, i) => ({ number: i + 1, title: `Ep ${i + 1}` })),
};

export function makePlanner(): RenamePlanner {
  return new RenamePlanner(new FilenameParser(parseFilename), new SeriesMatcher(), new EpisodeOffset());
}

/**
 * In-memory `NamerApi`. `files` maps folder -> filenames; `existing` is the set of paths
 * that "exist on disk". Folder planning uses the real `RenamePlanner`.
 */
export class FakeNamerApi implements NamerApi {
  animes = new Map<number, Anime>([
    [frieren.aid, frieren],
    [joblessS2.aid, joblessS2],
  ]);
  searchResults: SearchResult[] = [];
  files = new Map<string, string[]>();
  existing = new Set<string>();
  renameCalls: PlanEntry[][] = [];
  private planner = makePlanner();
  private targetNamer = new TargetNamer();

  async getAnime(aid: number): Promise<Anime> {
    const anime = this.animes.get(aid);
    if (!anime) {
      throw new Error(`AniDB has no anime with aid ${aid}.`);
    }
    return anime;
  }

  async searchTitles(_query: string, onProgress?: (received: number, total: number | null) => void) {
    onProgress?.(50, 100);
    onProgress?.(100, 100);
    return this.searchResults;
  }

  async listFolder(folder: string): Promise<string[]> {
    const names = this.files.get(folder) ?? [];
    return names.map((name) => `${folder}/${name}`);
  }

  async planFolder(files: string[], anime: Anime, offset: number): Promise<FolderPlan> {
    return this.planner.fromFolder(files, anime, offset);
  }

  async existingPaths(paths: string[]): Promise<string[]> {
    return paths.filter((file) => this.existing.has(file));
  }

  async applyRenames(
    entries: PlanEntry[],
    anime: Anime,
    onProgress?: (done: number, total: number) => void,
  ): Promise<RenameResult> {
    this.renameCalls.push(entries);
    const result: RenameResult = { renamed: [], skipped: [] };
    entries.forEach((entry, index) => {
      const to = this.targetNamer.targetPath(entry, anime);
      if (to === null) {
        result.skipped.push({ file: entry.source, reason: "no episode" });
      } else {
        result.renamed.push({ from: entry.source, to });
      }
      onProgress?.(index + 1, entries.length);
    });
    return result;
  }
}

/** A child container with the fake API, so each test gets fresh stores. */
export function storeContainer(api: NamerApi): DependencyContainer {
  const child = container.createChildContainer();
  child.register(NAMER_API, { useValue: api });
  return child;
}
