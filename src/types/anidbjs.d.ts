// anidbjs ships without types; this covers the parts we use.
declare module "anidbjs" {
  export interface AniDbTitle {
    title: string;
    language: string;
    type?: string;
  }

  export interface AniDbEpisode {
    id: number;
    episodeNumber: string;
    /** 1 = regular, 2 = special, 3 = credit, 4 = trailer, 5 = parody, 6 = other */
    type: number;
    titles: AniDbTitle[];
  }

  export interface AniDbAnime {
    id: number;
    episodeCount: number;
    titles: AniDbTitle[];
    episodes: AniDbEpisode[];
  }

  export default class AniDB {
    constructor(
      credentials: { client: string; version: string | number },
      options?: { timeout?: number; headers?: Record<string, string> },
    );
    anime(id: number): Promise<AniDbAnime>;
  }
}
