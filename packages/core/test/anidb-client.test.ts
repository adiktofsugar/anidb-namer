import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AniDbAnime } from "anidbjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AniDbClient } from "../src/services/anidb-client.ts";
import { Config } from "../src/services/config.ts";
import { DiskCache } from "../src/services/disk-cache.ts";

const rawAnime: AniDbAnime = {
  id: 1,
  episodeCount: 2,
  titles: [
    { title: "Kaze no Show", language: "x-jat", type: "main" },
    { title: "Show of Wind", language: "en", type: "official" },
  ],
  episodes: [
    { id: 12, episodeNumber: "2", type: 1, titles: [{ title: "Ni", language: "x-jat" }] },
    { id: 11, episodeNumber: "1", type: 1, titles: [{ title: "Beginning", language: "en" }] },
    { id: 13, episodeNumber: "S1", type: 2, titles: [{ title: "Special", language: "en" }] },
  ],
};

describe("AniDbClient", () => {
  let cacheDir: string;
  let config: Config;

  beforeEach(async () => {
    cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), "anidb-namer-test-"));
    config = Object.assign(new Config(), { cacheDir });
  });

  afterEach(async () => {
    await fs.rm(cacheDir, { recursive: true });
  });

  it("maps the response and caches it", async () => {
    const http = { anime: vi.fn(async () => rawAnime) };
    const client = new AniDbClient(http, new DiskCache(config, fs), config);

    const anime = await client.getAnime(1);
    expect(anime).toEqual({
      aid: 1,
      displayTitle: "Show of Wind",
      titles: ["Kaze no Show", "Show of Wind"],
      episodes: [
        { number: 1, title: "Beginning" },
        { number: 2, title: "Ni" },
      ],
    });

    await client.getAnime(1);
    expect(http.anime).toHaveBeenCalledTimes(1);
  });
});
