import Fuse from "fuse.js";
import { inject, injectable } from "tsyringe";
import type { DownloadProgress, SearchResult } from "../shared/anime.ts";
import { SeriesMatcher } from "./series-matcher.ts";
import { TitleIndex, type TitleRecord } from "./title-index.ts";

export const MAX_RESULTS = 30;

/** Fuzzy and exact search over AniDB's title dump. */
@injectable()
export class TitleSearch {
  private fuse: Fuse<TitleRecord> | undefined;
  private mainTitles = new Map<number, string>();
  private recordsByNormalizedTitle = new Map<string, TitleRecord[]>();

  constructor(
    @inject(TitleIndex) private index: TitleIndex,
    @inject(SeriesMatcher) private seriesMatcher: SeriesMatcher,
  ) {}

  /** Loads (and if needed downloads) the title dump. Call before searching. */
  async prepare(onProgress?: DownloadProgress): Promise<void> {
    if (this.fuse) {
      return;
    }
    const records = await this.index.load(onProgress);
    for (const record of records) {
      if (record.type === "main") {
        this.mainTitles.set(record.aid, record.title);
      }
      const normalizedTitle = this.seriesMatcher.normalize(record.title);
      const sameTitle = this.recordsByNormalizedTitle.get(normalizedTitle) ?? [];
      sameTitle.push(record);
      this.recordsByNormalizedTitle.set(normalizedTitle, sameTitle);
    }
    this.fuse = new Fuse(records, { keys: ["title"], threshold: 0.3, ignoreLocation: true });
  }

  search(query: string): SearchResult[] {
    if (!this.fuse) {
      throw new Error("TitleSearch.prepare() must be called before search()");
    }
    const matches = this.fuse.search(query);
    const records = matches.map((match) => match.item);
    return this.onePerAnime(records);
  }

  /** Anime with exactly this title, ignoring case, punctuation, and spacing. */
  findExact(title: string): SearchResult[] {
    if (!this.fuse) {
      throw new Error("TitleSearch.prepare() must be called before findExact()");
    }
    const normalizedTitle = this.seriesMatcher.normalize(title);
    if (normalizedTitle === "") {
      return [];
    }
    const records = this.recordsByNormalizedTitle.get(normalizedTitle) ?? [];
    return this.onePerAnime(records);
  }

  /** Many titles can match for the same anime; keeps the first one per aid. */
  private onePerAnime(records: TitleRecord[]): SearchResult[] {
    const results: SearchResult[] = [];
    const seenAids = new Set<number>();
    for (const { aid, title } of records) {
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
