import { flowResult } from "mobx";
import { beforeEach, describe, expect, it } from "vitest";
import { AnimeRefParser } from "../src/shared/anime-ref-parser.ts";
import { AnimeStore } from "../src/stores/anime-store.ts";
import { FakeNamerApi, frieren } from "./fixtures.ts";

describe("AnimeStore", () => {
  let api: FakeNamerApi;
  let store: AnimeStore;

  beforeEach(() => {
    api = new FakeNamerApi();
    store = new AnimeStore(api, new AnimeRefParser());
  });

  it("resolves a URL straight to the anime", async () => {
    await flowResult(store.resolve(`https://anidb.net/anime/${frieren.aid}`));
    expect(store.status).toBe("ready");
    expect(store.anime?.displayTitle).toBe(frieren.displayTitle);
  });

  it("searches by name, then loads the chosen result", async () => {
    api.searchResults = [{ aid: frieren.aid, mainTitle: "Sousou no Frieren", matchedTitle: "Frieren" }];
    const resolving = flowResult(store.resolve("frieren"));
    expect(store.status).toBe("loading");
    await resolving;

    expect(store.status).toBe("choosing");
    expect(store.searchResults).toHaveLength(1);
    expect(store.download).toEqual({ received: 100, total: 100 });

    await flowResult(store.choose(frieren.aid));
    expect(store.status).toBe("ready");
    expect(store.anime?.aid).toBe(frieren.aid);
  });

  it("reports no search results as an error", async () => {
    await flowResult(store.resolve("nothing like this"));
    expect(store.status).toBe("error");
    expect(store.error).toMatch(/No AniDB titles match/);
  });

  it("reports API errors", async () => {
    await flowResult(store.resolve("999999"));
    expect(store.status).toBe("error");
    expect(store.error).toMatch(/no anime with aid 999999/);
    expect(store.anime).toBeNull();
  });

  it("reports bad input", async () => {
    await flowResult(store.resolve("   "));
    expect(store.status).toBe("error");
  });

  it("offers guesses without picking one", async () => {
    const result = { aid: frieren.aid, mainTitle: "Sousou no Frieren", matchedTitle: "Frieren" };
    api.animeGuess = { query: "Frieren", results: [result] };
    await flowResult(store.guess("/shows", ["/shows/Frieren - 01.mkv"]));
    expect(store.status).toBe("choosing");
    expect(store.guessedFrom).toBe("Frieren");
    expect(store.searchResults).toEqual([result]);
    expect(store.anime).toBeNull();

    await flowResult(store.resolve(String(frieren.aid)));
    expect(store.guessedFrom).toBeNull();
  });

  it("drops the old anime when a guess finds nothing", async () => {
    await flowResult(store.resolve(String(frieren.aid)));
    await flowResult(store.guess("/shows", ["/shows/01.mkv"]));
    expect(store.status).toBe("idle");
    expect(store.anime).toBeNull();
    expect(store.error).toBeNull();
  });

  it("reports a failed guess", async () => {
    api.guessAnime = async () => {
      throw new Error("Couldn't download AniDB title dump: HTTP 503");
    };
    await flowResult(store.guess("/shows", ["/shows/01.mkv"]));
    expect(store.status).toBe("error");
    expect(store.error).toMatch(/HTTP 503/);
  });

  it.each([
    ["the wrong one was picked", frieren.aid, "ready"],
    ["the pick failed to load", 999999, "error"],
  ])("goes back to the list when %s", async (_case, aid, statusAfterPick) => {
    const result = { aid, mainTitle: "Sousou no Frieren", matchedTitle: "Frieren" };
    api.animeGuess = { query: "Frieren", results: [result] };
    await flowResult(store.guess("/shows", ["/shows/Frieren - 01.mkv"]));
    expect(store.canChooseAgain).toBe(false);
    await flowResult(store.choose(aid));
    expect(store.status).toBe(statusAfterPick);
    expect(store.canChooseAgain).toBe(true);

    store.chooseAgain();
    expect(store.status).toBe("choosing");
    expect(store.searchResults).toEqual([result]);
    expect(store.guessedFrom).toBe("Frieren");
    expect(store.anime).toBeNull();
    expect(store.error).toBeNull();
  });

  it("has no list to go back to after a direct lookup", async () => {
    await flowResult(store.resolve(String(frieren.aid)));
    expect(store.canChooseAgain).toBe(false);
  });
});
