import { parse as parseFilename } from "anitomy";
import { describe, expect, it } from "vitest";
import { EpisodeOffset } from "../src/shared/episode-offset.ts";
import { FilenameParser } from "../src/services/filename-parser.ts";
import { SeriesMatcher } from "../src/services/series-matcher.ts";
import { frieren, joblessS2 } from "./fixtures.ts";

const filenameParser = new FilenameParser(parseFilename);
const matcher = new SeriesMatcher();
const offset = new EpisodeOffset();

describe("FilenameParser", () => {
  it.each([
    ["[SubsPlease] Sousou no Frieren - 05 (1080p) [ABCD1234].mkv", 5],
    ["Frieren.S01E05.1080p.WEB.mkv", 5],
    ["[Group] Sousou no Frieren - 03v2 [720p].mkv", 3],
    ["/some/dir/Sousou no Frieren - 12.ass", 12],
    ["jobless reincarnation season 2 - 15.mkv", 15],
  ])("%s is episode %i", (file, episode) => {
    expect(filenameParser.parse(file)).toMatchObject({ episode, episodeType: "regular" });
  });

  it.each([
    ["[Group] Sousou no Frieren - NCOP1.mkv", "credit", 1],
    ["[Group] Sousou no Frieren - nced.mkv", "credit", null],
    ["[Group] Sousou no Frieren - 10 - PV.mkv", "regular", 10],
    ["[Group] The Ending - 01.mkv", "regular", 1],
    ["[Group] Sousou no Frieren - 28 - The Ending.mkv", "regular", 28],
    ["[Group] Sousou no Frieren OVA - 01.mkv", "regular", 1],
  ])("%s has AniDB type %s", (file, episodeType, episode) => {
    expect(filenameParser.parse(file)).toMatchObject({ episode, episodeType });
  });
});

describe("SeriesMatcher", () => {
  const matches = (file: string, anime = frieren) => matcher.matches(file, filenameParser.parse(file), anime);

  it("normalizes case, punctuation and diacritics", () => {
    expect(matcher.normalize("Frieren: Beyond Journey's End")).toBe("frierenbeyondjourneysend");
    expect(matcher.normalize("Pokémon")).toBe("pokemon");
  });

  it("matches files containing a title", () => {
    expect(matches("[SubsPlease] Sousou no Frieren - 05 (1080p).mkv")).toBe(true);
    expect(matches("Frieren.S01E05.1080p.WEB.mkv")).toBe(true);
  });

  it("matches when the parsed title is part of an AniDB title", () => {
    expect(matches("jobless reincarnation season 2 - 15.mkv", joblessS2)).toBe(true);
  });

  it("rejects other series", () => {
    expect(matches("[SubsPlease] Kusuriya no Hitorigoto - 05 (1080p).mkv")).toBe(false);
  });
});

describe("EpisodeOffset", () => {
  it("subtracts the offset", () => {
    expect(offset.apply(15, 12)).toBe(3);
  });

  it("drops episodes that fall below 1", () => {
    expect(offset.apply(12, 12)).toBeNull();
  });

  it("suggests an offset when nothing is in range", () => {
    expect(offset.suggest([13, 14, 15], joblessS2)).toBe(12);
  });

  it("suggests nothing when episodes already fit", () => {
    expect(offset.suggest([1, 2, 13], joblessS2)).toBeNull();
    expect(offset.suggest([], joblessS2)).toBeNull();
  });
});
