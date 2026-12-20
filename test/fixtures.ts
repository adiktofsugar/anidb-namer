import { parse as parseFilename } from "anitomy";
import type { Anime } from "../src/anime.ts";
import { EpisodeOffset } from "../src/episode-offset.ts";
import { FileExistence } from "../src/file-existence.ts";
import { FilenameParser } from "../src/filename-parser.ts";
import { RenamePlanner } from "../src/rename-planner.ts";
import { SeriesMatcher } from "../src/series-matcher.ts";
import type { FileSystem } from "../src/tokens.ts";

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

/** A FileSystem fake where only the given paths exist. Only `access` is implemented. */
export function fakeFs(existing: string[] = []): FileSystem {
  const existingSet = new Set(existing);
  const fake: Pick<FileSystem, "access"> = {
    access: async (file) => {
      if (!existingSet.has(String(file))) {
        throw new Error("ENOENT");
      }
    },
  };
  // Tests only exercise `access`; the rest of the module is never touched.
  return fake as FileSystem;
}

export function makePlanner(existing: string[] = []): RenamePlanner {
  return new RenamePlanner(
    new FilenameParser(parseFilename),
    new SeriesMatcher(),
    new EpisodeOffset(),
    new FileExistence(fakeFs(existing)),
  );
}
