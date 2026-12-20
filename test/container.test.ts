import { container } from "tsyringe";
import { expect, it } from "vitest";
import { Cli } from "../src/cli.ts";
import { registerDependencies } from "../src/container.ts";

it("resolves the whole object graph", () => {
  registerDependencies(container);
  expect(container.resolve(Cli)).toBeInstanceOf(Cli);
});
