import path from "node:path";
import envPaths from "env-paths";
import { singleton } from "tsyringe";

export interface AniDbClientRegistration {
  name: string;
  version: number;
}

@singleton()
export class Config {
  /**
   * AniDB registers HTTP and UDP clients separately, and a client only works with the API
   * it was registered for. Both belong to the "anidb-namer" project
   * (https://anidb.net/software/26183).
   */
  readonly anidbHttpClient: AniDbClientRegistration = { name: "anidbnamerhttp", version: 1 };
  /** Unused for now; the UDP API can identify files by ed2k hash, which HTTP can't. */
  readonly anidbUdpClient: AniDbClientRegistration = { name: "anidbnamercli", version: 1 };
  readonly userAgent = "anidb-namer/1";

  readonly titlesDumpUrl = "https://anidb.net/api/anime-titles.xml.gz";

  /** AniDB asks clients not to fetch the same data more than once a day. */
  readonly cacheMaxAgeMs = 24 * 60 * 60 * 1000;

  readonly cacheDir = envPaths("anidb-namer", { suffix: "" }).cache;
  readonly titlesDumpPath = path.join(this.cacheDir, "anime-titles.xml.gz");
}
