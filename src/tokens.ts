import type * as fsPromises from "node:fs/promises";
import type { AniDbAnime } from "anidbjs";
import type { AnitomyResult } from "anitomy";

/** Injection tokens for outside libraries and Node APIs, so tests can swap in fakes. */

export interface AniDbHttp {
  anime(id: number): Promise<AniDbAnime>;
}
export const ANIDB_HTTP = Symbol("ANIDB_HTTP");

export type FileSystem = typeof fsPromises;
export const FS = Symbol("FS");

export type Fetch = typeof globalThis.fetch;
export const FETCH = Symbol("FETCH");

export type FilenameParserFn = (filename: string) => AnitomyResult | undefined;
export const FILENAME_PARSER_FN = Symbol("FILENAME_PARSER_FN");
