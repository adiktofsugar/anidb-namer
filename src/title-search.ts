import Fuse from "fuse.js";
import { inject, injectable } from "tsyringe";
import { type DownloadProgress, TitleIndex, type TitleRecord } from "./title-index.ts";

export interface SearchResult {
  aid: number;
  /** The anime's main title. */
  mainTitle: string;
  /** The title that matched the query (may equal mainTitle). */
  matchedTitle: string;
}

const MAX_RESULTS = 30;

/** Fuzzy search over AniDB's title dump. */
@injectable()
export class TitleSearch {
  private fuse: Fuse<TitleRecord> | undefined;
  private mainTitles = new Map<number, string>();

  constructor(@inject(TitleIndex) private index: TitleIndex) {}

  /** Loads (and if needed downloads) the title dump. Call before search(). */
  async prepare(onProgress?: DownloadProgress): Promise<void> {
    if (this.fuse) {
      return;
    }
    const records = await this.index.load(onProgress);
    for (const record of records) {
      if (record.type === "main") {
        this.mainTitles.set(record.aid, record.title);
      }
    }
    this.fuse = new Fuse(records, { keys: ["title"], threshold: 0.3, ignoreLocation: true });
  }

  search(query: string): SearchResult[] {
    if (!this.fuse) {
      throw new Error("TitleSearch.prepare() must be called before search()");
    }
    const matches = this.fuse.search(query);

    // Many titles can match for the same anime; keep the best one per aid.
    const results: SearchResult[] = [];
    const seenAids = new Set<number>();
    for (const match of matches) {
      const { aid, title } = match.item;
      if (seenAids.has(aid)) {
        continue;
      }
      seenAids.add(aid);
      const mainTitle = this.mainTitles.get(aid) ?? title;
      results.push({ aid, mainTitle, matchedTitle: title });
      if (results.length >= MAX_RESULTS) {
        break;
      }
    }
    return results;
  }
}
