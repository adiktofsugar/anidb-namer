import type { AniDbAnime, AniDbTitle } from "anidbjs";
import { inject, injectable } from "tsyringe";
import type { Anime, Episode } from "../shared/anime.ts";
import { EPISODE_TYPE_CODES } from "../shared/episode-type.ts";
import { Config } from "./config.ts";
import { DiskCache } from "./disk-cache.ts";
import { ANIDB_HTTP, type AniDbHttp } from "./tokens.ts";

/** Fetches anime from AniDB's HTTP API, caching responses so we never re-request within a day. */
@injectable()
export class AniDbClient {
  constructor(
    @inject(ANIDB_HTTP) private http: AniDbHttp,
    @inject(DiskCache) private cache: DiskCache,
    @inject(Config) private config: Config,
  ) {}

  async getAnime(aid: number): Promise<Anime> {
    const raw = await this.getRawAnime(aid);
    return toAnime(raw);
  }

  private async getRawAnime(aid: number): Promise<AniDbAnime> {
    const cacheKey = `anime/${aid}`;
    const cached = await this.cache.get<AniDbAnime>(cacheKey, this.config.cacheMaxAgeMs);
    if (cached) {
      return cached;
    }
    const fetched = await this.fetchAnime(aid);
    await this.cache.set(cacheKey, fetched);
    return fetched;
  }

  private async fetchAnime(aid: number): Promise<AniDbAnime> {
    try {
      return await this.http.anime(aid);
    } catch (error) {
      throw this.explain(error, aid);
    }
  }

  /** anidbjs errors carry AniDB's code but not much of a message. */
  private explain(error: unknown, aid: number): Error {
    const code = error instanceof Error && "code" in error ? String(error.code) : undefined;
    const { name, version } = this.config.anidbHttpClient;
    const client = `"${name}" v${version}`;
    switch (code) {
      case "302":
        return new Error(`AniDB rejected client ${client} (code 302). Check it's registered as an HTTP client (not UDP) and active at anidb.net.`);
      case "500":
        return new Error("AniDB says this IP is banned (code 500). Wait before trying again; bans usually last a day.");
      case "404":
      case "998":
        return new Error(`AniDB has no anime with aid ${aid}.`);
      default:
        return error instanceof Error ? error : new Error(String(error));
    }
  }
}

function toAnime(raw: AniDbAnime): Anime {
  let officialEnglish: string | undefined;
  let main: string | undefined;
  for (const { type, language, title } of raw.titles) {
    if (type === "official" && language === "en") officialEnglish ??= title;
    if (type === "main") main ??= title;
  }
  const displayTitle = officialEnglish ?? main ?? raw.titles[0]?.title ?? "";

  const regularEpisodes = raw.episodes.filter((e) => e.type === EPISODE_TYPE_CODES.regular);
  const episodes: Episode[] = regularEpisodes.map((e) => ({
    number: Number(e.episodeNumber),
    title: pickEpisodeTitle(e.titles),
  }));
  episodes.sort((a, b) => a.number - b.number);

  return {
    aid: raw.id,
    displayTitle,
    titles: raw.titles.map((t) => t.title),
    episodes,
  };
}

function pickEpisodeTitle(titles: AniDbTitle[]): string {
  const titleByLanguage: Record<string, string> = {};
  for (const { language, title } of titles) {
    titleByLanguage[language] ??= title;
  }
  return titleByLanguage.en ?? titleByLanguage["x-jat"] ?? titles[0]?.title ?? "";
}
