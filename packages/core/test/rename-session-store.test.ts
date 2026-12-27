import { flowResult } from "mobx";
import { beforeEach, describe, expect, it } from "vitest";
import { AnimeRefParser } from "../src/shared/anime-ref-parser.ts";
import { EpisodeOffset } from "../src/shared/episode-offset.ts";
import { TargetNamer } from "../src/shared/target-namer.ts";
import { AnimeStore } from "../src/stores/anime-store.ts";
import { RenameSessionStore } from "../src/stores/rename-session-store.ts";
import { FakeNamerApi, frieren, joblessS2 } from "./fixtures.ts";

const FRIEREN_01 = "/shows/Frieren Beyond Journey's End - 01 - Episode 1.mkv";

describe("RenameSessionStore", () => {
  let api: FakeNamerApi;
  let animeStore: AnimeStore;
  let session: RenameSessionStore;

  beforeEach(() => {
    api = new FakeNamerApi();
    animeStore = new AnimeStore(api, new AnimeRefParser());
    session = new RenameSessionStore(api, animeStore, new TargetNamer(), new EpisodeOffset());
  });

  async function loadAnime(aid: number) {
    await flowResult(animeStore.resolve(String(aid)));
  }

  async function loadFolder(names: string[], offset = 0) {
    api.files.set("/shows", names);
    await flowResult(session.loadFolder("/shows", offset));
    await session.whenTargetsChecked();
  }

  it("loads a folder: entries, skipped files, and targets", async () => {
    await loadAnime(frieren.aid);
    await loadFolder(["[Group] Sousou no Frieren - 01.mkv", "[Group] Sousou no Frieren - 02.mkv", "Other Show - 01.mkv"]);

    expect(session.entries.map((e) => e.episode)).toEqual([1, 2]);
    expect(session.skipped).toEqual(["/shows/Other Show - 01.mkv"]);
    expect(session.targetFor(0)?.path).toBe(FRIEREN_01);
    expect(session.problems.size).toBe(0);
    expect(session.canApply).toBe(true);
  });

  it("blocks apply on duplicates until fixed", async () => {
    await loadAnime(frieren.aid);
    await loadFolder(["Sousou no Frieren - 01.mkv", "Sousou no Frieren - 02.mkv"]);

    session.setEpisode(1, 1);
    expect(session.hasDuplicates).toBe(true);
    expect(session.canApply).toBe(false);
    const kinds = session.problems.get("/shows/Sousou no Frieren - 02.mkv")?.map((p) => p.kind);
    expect(kinds).toEqual(["duplicate-target"]);

    session.setEpisode(1, 2);
    expect(session.canApply).toBe(true);
  });

  describe("isExactMatch", () => {
    const names = ["Sousou no Frieren - 01.mkv", "Sousou no Frieren - 02.mkv"];

    beforeEach(() => loadAnime(frieren.aid));

    it("is true when every file has a free target, ignoring skipped files", async () => {
      await loadFolder([...names, "Other Show - 01.mkv"]);
      expect(session.skipped).toHaveLength(1);
      expect(session.isExactMatch).toBe(true);
    });

    it("is false with nothing loaded", () => {
      expect(session.isExactMatch).toBe(false);
    });

    it("is false when a file has no episode, an unknown one, or a duplicate", async () => {
      await loadFolder(names);
      for (const episode of [null, 99, 1]) {
        session.setEpisode(1, episode);
        await session.whenTargetsChecked();
        expect(session.isExactMatch).toBe(false);
      }
    });

    it("is false when a target exists, including after reloading the same folder", async () => {
      api.existing.add(FRIEREN_01);
      await loadFolder(names);
      expect(session.isExactMatch).toBe(false);
      await loadFolder(names);
      expect(session.isExactMatch).toBe(false);
    });

    it("is false until the target check finishes", async () => {
      api.files.set("/shows", names);
      await flowResult(session.loadFolder("/shows", 0));
      session.setEpisode(1, 3);
      expect(session.checkingTargets).toBe(true);
      expect(session.isExactMatch).toBe(false);
      await session.whenTargetsChecked();
      expect(session.isExactMatch).toBe(true);
    });
  });

  it("flags unknown episodes and existing targets", async () => {
    await loadAnime(frieren.aid);
    api.existing.add(FRIEREN_01);
    await loadFolder(["Sousou no Frieren - 01.mkv", "Sousou no Frieren - 02.mkv"]);

    const kindsFor = (name: string) => session.problems.get(`/shows/${name}`)?.map((p) => p.kind);
    expect(kindsFor("Sousou no Frieren - 01.mkv")).toEqual(["target-exists"]);

    session.setEpisode(1, 99);
    await session.whenTargetsChecked();
    expect(kindsFor("Sousou no Frieren - 02.mkv")).toEqual(["unknown-episode"]);
  });

  it("re-checks existing targets when an episode changes", async () => {
    await loadAnime(frieren.aid);
    await loadFolder(["Sousou no Frieren - 02.mkv"]);
    expect(session.problems.size).toBe(0);

    api.existing.add(FRIEREN_01);
    session.setEpisode(0, 1);
    expect(session.checkingTargets).toBe(true);
    await session.whenTargetsChecked();
    expect(session.problems.get("/shows/Sousou no Frieren - 02.mkv")?.[0]?.kind).toBe("target-exists");
  });

  it("suggests an offset only when nothing fits and no offset was given", async () => {
    await loadAnime(joblessS2.aid);
    await loadFolder(["jobless reincarnation season 2 - 13.mkv", "jobless reincarnation season 2 - 14.mkv"]);
    expect(session.offsetSuggestion).toBe(12);

    await loadFolder(["jobless reincarnation season 2 - 13.mkv", "jobless reincarnation season 2 - 14.mkv"], 12);
    expect(session.offsetSuggestion).toBeNull();
    expect(session.entries.map((e) => e.episode)).toEqual([1, 2]);
  });

  it("loads single files and ranges before the anime is known", () => {
    session.loadSingle("/shows/x.mkv", 3);
    expect(session.entries).toEqual([{ source: "/shows/x.mkv", episode: 3 }]);

    session.loadRange(["/shows/a.mkv", "/shows/b.mkv"], { start: 5, end: 6 });
    expect(session.entries.map((e) => e.episode)).toEqual([5, 6]);
    expect(session.targetFor(0)).toBeNull();

    expect(() => session.loadRange(["/shows/a.mkv"], { start: 1, end: 3 })).toThrow(/3 episodes/);
  });

  it("applies with progress and records the result", async () => {
    await loadAnime(frieren.aid);
    await loadFolder(["Sousou no Frieren - 01.mkv", "Sousou no Frieren - 02.mkv"]);
    session.setEpisode(1, null);

    const result = await flowResult(session.apply());
    expect(result.renamed).toEqual([{ from: "/shows/Sousou no Frieren - 01.mkv", to: FRIEREN_01 }]);
    expect(result.skipped).toEqual([{ file: "/shows/Sousou no Frieren - 02.mkv", reason: "no episode" }]);
    expect(session.applyProgress).toEqual({ done: 2, total: 2 });
    expect(session.result).toEqual(result);
    // The API gets plain objects, not MobX proxies (needed for IPC later).
    expect(api.renameCalls[0]).toEqual([
      { source: "/shows/Sousou no Frieren - 01.mkv", episode: 1 },
      { source: "/shows/Sousou no Frieren - 02.mkv", episode: null },
    ]);
  });

  it("won't apply a folder matched against a different anime", async () => {
    await loadAnime(frieren.aid);
    await loadFolder(["Sousou no Frieren - 01.mkv"]);
    expect(session.isPlanCurrent).toBe(true);

    await loadAnime(joblessS2.aid);
    expect(session.isPlanCurrent).toBe(false);
    expect(session.canApply).toBe(false);
    await expect(flowResult(session.apply())).rejects.toThrow(/load them again/);
    expect(api.renameCalls).toEqual([]);
  });

  it("applies episodes the user gave to whichever anime is chosen", async () => {
    session.loadSingle("/shows/x.mkv", 1);
    expect(session.isPlanCurrent).toBe(false);

    await loadAnime(frieren.aid);
    expect(session.canApply).toBe(true);
    await loadAnime(joblessS2.aid);
    expect(session.canApply).toBe(true);
  });

  it("drops the old plan when reloading the folder fails", async () => {
    await loadAnime(frieren.aid);
    await loadFolder(["Sousou no Frieren - 01.mkv"]);
    api.listFolder = async () => {
      throw new Error("folder is gone");
    };

    await expect(flowResult(session.loadFolder("/shows", 0))).rejects.toThrow("folder is gone");
    expect(session.isPlanCurrent).toBe(false);
    expect(session.canApply).toBe(false);
  });

  it("is current but empty when no files match", async () => {
    await loadAnime(frieren.aid);
    await loadFolder(["Other Show - 01.mkv"]);
    expect(session.isPlanCurrent).toBe(true);
    expect(session.canApply).toBe(false);
  });

  it("refuses to load a folder without an anime", async () => {
    await expect(flowResult(session.loadFolder("/shows", 0))).rejects.toThrow(/No anime/);
  });
});
