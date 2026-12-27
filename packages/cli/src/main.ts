import "reflect-metadata";
import { styleText } from "node:util";
import { container } from "tsyringe";
import { UsageError, USAGE } from "./args-parser.ts";
import { Cli } from "./cli.ts";
import { registerCliDependencies } from "./cli-container.ts";

registerCliDependencies(container);
const cli = container.resolve(Cli);

try {
  await cli.run(process.argv.slice(2));
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(styleText("red", message));
  if (error instanceof UsageError) {
    console.error(`\n${USAGE}`);
    process.exitCode = 2;
  } else {
    process.exitCode = 1;
  }
}
