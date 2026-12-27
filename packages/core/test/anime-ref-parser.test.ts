import { describe, expect, it } from "vitest";
import { AnimeRefParser } from "../src/shared/anime-ref-parser.ts";

const parser = new AnimeRefParser();

describe("AnimeRefParser", () => {
  it.each([
    "https://anidb.net/anime/18104",
    "anidb.net/anime/18104/",
    "https://anidb.net/a18104",
    "http://anidb.net/perl-bin/animedb.pl?show=anime&aid=18104",
    "18104",
    " 18104 ",
  ])("reads %s as aid 18104", (input) => {
    expect(parser.parse(input)).toEqual({ kind: "id", aid: 18104 });
  });

  it("treats anything else as a name", () => {
    expect(parser.parse("Sousou no Frieren")).toEqual({ kind: "name", query: "Sousou no Frieren" });
  });

  it("searches numeric titles with forceSearch", () => {
    expect(parser.parse("86", { forceSearch: true })).toEqual({ kind: "name", query: "86" });
  });

  it("rejects empty input", () => {
    expect(() => parser.parse("  ")).toThrow();
  });
});
