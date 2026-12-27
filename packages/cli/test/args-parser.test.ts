import { describe, expect, it } from "vitest";
import { ArgsParser, UsageError } from "../src/args-parser.ts";

const parser = new ArgsParser();
const run = (argv: string[]) => {
  const parsed = parser.parse(argv);
  if (parsed.kind !== "run") {
    throw new Error("expected run");
  }
  return parsed.args;
};

describe("ArgsParser", () => {
  it("parses folder mode", () => {
    expect(run(["18104", "/x"])).toEqual({
      anime: "18104",
      mode: { kind: "folder", folder: "/x", epOffset: 0 },
      forceSearch: false,
      dryRun: false,
    });
  });

  it("parses --ep-offset", () => {
    expect(run(["18104", "--ep-offset=12", "/x"]).mode).toEqual({ kind: "folder", folder: "/x", epOffset: 12 });
  });

  it("parses --ep", () => {
    expect(run(["18104", "--ep", "3", "f.mkv"]).mode).toEqual({ kind: "single", file: "f.mkv", episode: 3 });
  });

  it("parses --eps with several files", () => {
    expect(run(["18104", "--eps", "1-2", "a.mkv", "b.mkv"]).mode).toEqual({
      kind: "range",
      targets: ["a.mkv", "b.mkv"],
      range: { start: 1, end: 2 },
    });
  });

  it("parses flags", () => {
    const args = run(["86", "--search", "--dry-run", "/x"]);
    expect(args.forceSearch).toBe(true);
    expect(args.dryRun).toBe(true);
  });

  it("returns help", () => {
    expect(parser.parse(["-h"])).toEqual({ kind: "help" });
  });

  it.each([
    [[]],
    [["18104"]],
    [["18104", "/x", "/y"]],
    [["18104", "--bogus", "/x"]],
    [["18104", "--ep", "3", "--eps", "1-2", "f"]],
    [["18104", "--ep", "3", "--ep-offset", "2", "f"]],
    [["18104", "--ep", "0", "f"]],
    [["18104", "--ep", "abc", "f"]],
    [["18104", "--eps", "5-2", "/x"]],
    [["18104", "--eps", "1-2"]],
    [["18104", "--ep-offset", "-1", "/x"]],
  ])("rejects %j", (argv) => {
    expect(() => parser.parse(argv)).toThrow(UsageError);
  });
});
