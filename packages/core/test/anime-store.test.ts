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
});
