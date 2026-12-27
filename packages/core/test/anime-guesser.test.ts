import { parse as parseFilename } from "anitomy";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AnimeGuesser } from "../src/services/anime-guesser.ts";
import { FilenameParser } from "../src/services/filename-parser.ts";
import { SeriesMatcher } from "../src/services/series-matcher.ts";
import type { TitleIndex, TitleRecord } from "../src/services/title-index.ts";
import { TitleSearch } from "../src/services/title-search.ts";

const TITLES: [aid: number, title: string][] = [
  [1, "Spy x Family"],
  [2, "Spy x Family Season 2"],
  [3, "Goblin Slayer"],
  [4, "Goblin Slayer II"],
  [5, "Fruits Basket"],
  [6, "Fruits Basket (2019)"],
  [7, "Kanon"],
  [8, "Attack on Titan"],
];

const load = vi.fn<TitleIndex["load"]>();
let guesser: AnimeGuesser;

beforeEach(() => {
  const records: TitleRecord[] = TITLES.map(([aid, title]) => ({ aid, title, type: "main", lang: "en" }));
  load.mockReset().mockResolvedValue(records);
  const matcher = new SeriesMatcher();
  const search = new TitleSearch({ load } as unknown as TitleIndex, matcher);
  guesser = new AnimeGuesser(new FilenameParser(parseFilename), search);
});

async function bestGuess(folder: string, names: string[]): Promise<number | undefined> {
  const files = names.map((name) => `${folder}/${name}`);
  const { results } = await guesser.guess(folder, files);
  return results[0]?.aid;
}

describe("AnimeGuesser", () => {
  it.each([
    ["S2 in the title", "/tv/x", ["[G] Spy x Family S2 - 01.mkv", "[G] Spy x Family S2 - 02.mkv"], 2],
    ["S02E03", "/tv/x", ["Spy.x.Family.S02E03.1080p.mkv"], 2],
    ["first season", "/tv/x", ["Spy.x.Family.S01E03.1080p.mkv"], 1],
    ["roman numeral", "/tv/x", ["[G] Goblin Slayer II - 01.mkv"], 4],
    ["year", "/tv/x", ["[G] Fruits Basket (2019) - 01.mkv"], 6],
    ["season folder", "/tv/Spy x Family/Season 2", ["01.mkv", "02.mkv"], 2],
    ["titled files in a season folder", "/tv/Spy x Family/Season 2", ["Spy x Family - 01.mkv"], 2],
    ["folder anitomy finds no title in", "/tv/Kanon", ["01.mkv", "02.mkv"], 7],
    ["folder anitomy cuts short", "/tv/Attack on Titan", ["01 - One.mkv", "02 - Two.mkv"], 8],
    ["tagged folder", "/tv/[G] Goblin Slayer II [1080p]", ["01.mkv"], 4],
  ])("puts the right anime first: %s", async (_case, folder, names, aid) => {
    expect(await bestGuess(folder, names)).toBe(aid);
  });

  it("goes by the title most files have, ignoring credits", async () => {
    const names = [
      "[G] Kanon - 01.mkv",
      "[G] Goblin Slayer - 01.mkv",
      "[G] Goblin Slayer - 02.mkv",
      "[G] Kanon - NCOP1.mkv",
      "[G] Kanon - NCOP2.mkv",
      "[G] Kanon - NCOP3.mkv",
    ];
    expect(await bestGuess("/tv/x", names)).toBe(3);
  });

  it("lists each anime once, with similar titles after the exact one", async () => {
    const { query, results } = await guesser.guess("/tv/Goblin Slayer", ["/tv/Goblin Slayer/Goblin Slayer - 01.mkv"]);
    expect(query).toBe("Goblin Slayer");
    expect(results.map((result) => result.aid)).toEqual([3, 4]);
  });

  it("finds nothing for unknown titles", async () => {
    expect(await bestGuess("/tv/zzzzqqqq", ["wwwwvvvv - 01.mkv"])).toBeUndefined();
  });

  it("doesn't load the titles for an empty folder", async () => {
    expect(await guesser.guess("/tv/Kanon", [])).toEqual({ query: null, results: [] });
    expect(load).not.toHaveBeenCalled();
  });
});
