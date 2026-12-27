import "reflect-metadata";
import { styleText } from "node:util";
import { UsageError, USAGE } from "./args-parser.ts";
import { Cli } from "./cli.ts";
import { createCliContainer } from "./cli-container.ts";

const cli = createCliContainer().resolve(Cli);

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
