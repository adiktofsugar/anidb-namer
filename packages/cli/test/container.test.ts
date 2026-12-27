import { AnimeStore, NAMER_API, RenameSessionStore } from "@anidb-namer/core";
import { expect, it } from "vitest";
import { Cli } from "../src/cli.ts";
import { createCliContainer } from "../src/cli-container.ts";

it("resolves the whole object graph, with stores scoped to the run", () => {
  const run = createCliContainer();
  expect(run.resolve(Cli)).toBeInstanceOf(Cli);
  expect(run.resolve(NAMER_API)).toBeDefined();
  expect(run.resolve(AnimeStore)).toBe(run.resolve(AnimeStore));

  const otherRun = createCliContainer();
  expect(otherRun.resolve(RenameSessionStore)).not.toBe(run.resolve(RenameSessionStore));
});
