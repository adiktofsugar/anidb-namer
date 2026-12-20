import { injectable } from "tsyringe";

export type AnimeRef = { kind: "id"; aid: number } | { kind: "name"; query: string };

// anidb.net/anime/18104, anidb.net/a18104, anidb.net/perl-bin/animedb.pl?show=anime&aid=18104
const ANIDB_URL = /anidb\.net\/(?:anime\/(\d+)|a(\d+)\b|perl-bin\/animedb\.pl\?\S*?\baid=(\d+))/i;
const BARE_ID = /^\d+$/;

/** Turns the <anime> argument (URL, ID, or name) into something we can look up. */
@injectable()
export class AnimeRefParser {
  parse(input: string, options: { forceSearch?: boolean } = {}): AnimeRef {
    const trimmed = input.trim();
    if (trimmed === "") {
      throw new Error("No anime given");
    }
    if (options.forceSearch) {
      return { kind: "name", query: trimmed };
    }

    const urlMatch = ANIDB_URL.exec(trimmed);
    if (urlMatch) {
      const idText = urlMatch[1] ?? urlMatch[2] ?? urlMatch[3];
      return { kind: "id", aid: Number(idText) };
    }
    if (BARE_ID.test(trimmed)) {
      return { kind: "id", aid: Number(trimmed) };
    }
    return { kind: "name", query: trimmed };
  }
}
