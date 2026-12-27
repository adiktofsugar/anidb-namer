import { describe, expect, it } from "vitest";
import { TargetNamer } from "../src/shared/target-namer.ts";
import { frieren, joblessS2, makePlanner } from "./fixtures.ts";

describe("RenamePlanner.fromFolder", () => {
  const planner = makePlanner();

  it("plans every file in order, marking other series", () => {
    const files = ["/a/Some Other Show - 01.mkv", "/a/Sousou no Frieren - 01.mkv", "/a/Sousou no Frieren - 02.mkv"];
    const plan = planner.fromFolder(files, frieren, 0);
    expect(plan.files).toEqual([
      { source: "/a/Some Other Show - 01.mkv", parsedEpisode: 1, episode: 1, matchesSeries: false },
      { source: "/a/Sousou no Frieren - 01.mkv", parsedEpisode: 1, episode: 1, matchesSeries: true },
      { source: "/a/Sousou no Frieren - 02.mkv", parsedEpisode: 2, episode: 2, matchesSeries: true },
    ]);
  });

  it("applies the episode offset", () => {
    const plan = planner.fromFolder(["/a/jobless reincarnation season 2 - 15.mkv"], joblessS2, 12);
    expect(plan.files[0]).toMatchObject({ parsedEpisode: 15, episode: 3 });
  });

  it("doesn't take a creditless opening or ending for an episode", () => {
    const files = ["/a/Sousou no Frieren - NCOP1.mkv", "/a/Sousou no Frieren NCED 02 [1080p].mkv"];
    const plan = planner.fromFolder(files, frieren, 0);
    expect(plan.files.map((file) => file.episode)).toEqual([null, null]);
    expect(plan.files.map((file) => file.matchesSeries)).toEqual([true, true]);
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
