import { describe, expect, it } from "vitest";
import { TargetNamer } from "../src/shared/target-namer.ts";
import { frieren, joblessS2, makePlanner } from "./fixtures.ts";

describe("RenamePlanner.fromFolder", () => {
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

  it("applies the episode offset", () => {
    const plan = planner.fromFolder(["/a/jobless reincarnation season 2 - 15.mkv"], joblessS2, 12);
    expect(plan.entries[0]?.episode).toBe(3);
    expect(plan.parsedEpisodes).toEqual([15]);
  });
});

describe("TargetNamer", () => {
  const namer = new TargetNamer();

  it("pads episode numbers and keeps the extension", () => {
    const name = namer.targetName({ source: "/a/whatever.mkv", episode: 3 }, frieren);
    expect(name).toBe("Frieren Beyond Journey's End - 03 - Episode 3.mkv");
  });

  it("pads to three digits for long series", () => {
    const longAnime = { ...frieren, episodes: [{ number: 7, title: "T" }, { number: 120, title: "U" }] };
    expect(namer.targetName({ source: "/a/x.mp4", episode: 7 }, longAnime)).toBe(
      "Frieren Beyond Journey's End - 007 - T.mp4",
    );
  });

  it("strips characters that aren't allowed in filenames", () => {
    const anime = { ...frieren, episodes: [{ number: 1, title: 'What/is "this"?' }] };
    expect(namer.targetName({ source: "/a/x.mkv", episode: 1 }, anime)).toBe(
      "Frieren Beyond Journey's End - 01 - Whatis this.mkv",
    );
  });

  it("returns null for unknown episodes", () => {
    expect(namer.targetName({ source: "/a/x.mkv", episode: 99 }, frieren)).toBeNull();
    expect(namer.targetPath({ source: "/a/x.mkv", episode: null }, frieren)).toBeNull();
  });

  it("builds the full path next to the source, normalizing Windows separators", () => {
    expect(namer.targetPath({ source: "/a/x.mkv", episode: 1 }, frieren)).toBe(
      "/a/Frieren Beyond Journey's End - 01 - Episode 1.mkv",
    );
    expect(namer.targetPath({ source: "C:\\shows\\x.mkv", episode: 1 }, frieren)).toBe(
      "C:/shows/Frieren Beyond Journey's End - 01 - Episode 1.mkv",
    );
    expect(namer.samePath("C:\\shows\\x.mkv", "C:/shows/x.mkv")).toBe(true);
  });
});
