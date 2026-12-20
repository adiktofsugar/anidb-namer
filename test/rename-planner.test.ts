import { describe, expect, it } from "vitest";
import { frieren, joblessS2, makePlanner } from "./fixtures.ts";

describe("RenamePlanner", () => {
  const planner = makePlanner();

  it("builds a folder plan, skipping other series", () => {
    const files = ["/a/Sousou no Frieren - 01.mkv", "/a/Sousou no Frieren - 02.mkv", "/a/Some Other Show - 01.mkv"];
    const plan = planner.fromFolder(files, frieren, 0);
    expect(plan.entries).toEqual([
      { source: "/a/Sousou no Frieren - 01.mkv", episode: 1 },
      { source: "/a/Sousou no Frieren - 02.mkv", episode: 2 },
    ]);
    expect(plan.skipped).toEqual(["/a/Some Other Show - 01.mkv"]);
  });

  it("applies the episode offset in folder mode", () => {
    const plan = planner.fromFolder(["/a/jobless reincarnation season 2 - 15.mkv"], joblessS2, 12);
    expect(plan.entries[0]?.episode).toBe(3);
    expect(plan.parsedEpisodes).toEqual([15]);
  });

  it("assigns a range in order and checks the count", () => {
    const plan = planner.fromRange(["/a/x.mkv", "/a/y.mkv"], { start: 5, end: 6 });
    expect(plan.entries.map((e) => e.episode)).toEqual([5, 6]);
    expect(() => planner.fromRange(["/a/x.mkv"], { start: 1, end: 3 })).toThrow(/3 episodes/);
  });

  it("pads episode numbers and keeps the extension", () => {
    const name = planner.targetName({ source: "/a/whatever.mkv", episode: 3 }, frieren);
    expect(name).toBe("Frieren Beyond Journey's End - 03 - Episode 3.mkv");
  });

  it("pads to three digits for long series", () => {
    const longAnime = { ...frieren, episodes: [{ number: 7, title: "T" }, { number: 120, title: "U" }] };
    expect(planner.targetName({ source: "/a/x.mp4", episode: 7 }, longAnime)).toBe(
      "Frieren Beyond Journey's End - 007 - T.mp4",
    );
  });

  it("strips characters that aren't allowed in filenames", () => {
    const anime = { ...frieren, episodes: [{ number: 1, title: 'What/is "this"?' }] };
    expect(planner.targetName({ source: "/a/x.mkv", episode: 1 }, anime)).toBe(
      "Frieren Beyond Journey's End - 01 - Whatis this.mkv",
    );
  });

  it("returns null for unknown episodes", () => {
    expect(planner.targetName({ source: "/a/x.mkv", episode: 99 }, frieren)).toBeNull();
    expect(planner.targetName({ source: "/a/x.mkv", episode: null }, frieren)).toBeNull();
  });

  it("finds duplicates, unknown episodes, and existing targets", async () => {
    const existingTarget = "/a/Frieren Beyond Journey's End - 05 - Episode 5.mkv";
    const plannerWithFile = makePlanner([existingTarget]);
    const entries = [
      { source: "/a/one.mkv", episode: 1 },
      { source: "/a/two.mkv", episode: 1 },
      { source: "/a/three.mkv", episode: 99 },
      { source: "/a/four.mkv", episode: 5 },
      { source: "/a/five.mkv", episode: null },
    ];
    const problems = await plannerWithFile.findProblems(entries, frieren);
    const kinds = (source: string) => problems.get(source)?.map((p) => p.kind);
    expect(kinds("/a/one.mkv")).toEqual(["duplicate-target"]);
    expect(kinds("/a/two.mkv")).toEqual(["duplicate-target"]);
    expect(kinds("/a/three.mkv")).toEqual(["unknown-episode"]);
    expect(kinds("/a/four.mkv")).toEqual(["target-exists"]);
    expect(kinds("/a/five.mkv")).toBeUndefined();
  });
});
