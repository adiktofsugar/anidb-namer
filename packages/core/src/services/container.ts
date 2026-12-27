import fsPromises from "node:fs/promises";
import AniDB from "anidbjs";
import { parse as parseFilename } from "anitomy";
import { type DependencyContainer, instanceCachingFactory } from "tsyringe";
import { Config } from "./config.ts";
import { ANIDB_HTTP, type AniDbHttp, FETCH, FILENAME_PARSER_FN, FS } from "./tokens.ts";

/**
 * Registers the outside-world dependencies. Classes register themselves via
 * @injectable / @singleton, so only the tokens need wiring here.
 */
export function registerDependencies(container: DependencyContainer): void {
  container.register(FS, { useValue: fsPromises });
  container.register(FETCH, { useValue: globalThis.fetch.bind(globalThis) });
  container.register(FILENAME_PARSER_FN, { useValue: parseFilename });
  container.register<AniDbHttp>(ANIDB_HTTP, {
    useFactory: instanceCachingFactory((c) => {
      const config = c.resolve(Config);
      const { name, version } = config.anidbHttpClient;
      const credentials = { client: name, version };
      const options = { timeout: 15_000, headers: { "user-agent": config.userAgent } };
      return new AniDB(credentials, options);
    }),
  });
}
