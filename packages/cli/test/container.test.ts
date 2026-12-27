import { AnimeStore } from "@anidb-namer/core";
import { container } from "tsyringe";
import { expect, it } from "vitest";
import { Cli } from "../src/cli.ts";
import { registerCliDependencies } from "../src/cli-container.ts";

it("resolves the whole object graph, with shared stores", () => {
  registerCliDependencies(container);
  expect(container.resolve(Cli)).toBeInstanceOf(Cli);
  expect(container.resolve(AnimeStore)).toBe(container.resolve(AnimeStore));
});
