#!/usr/bin/env node
// Runs the TypeScript source through tsx, so `npm link` gives a working `anidb-name`
// without tsx being installed globally.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { register } from "tsx/esm/api";

// tsx looks for tsconfig.json in the current directory by default, so running from any
// other folder would lose `experimentalDecorators` (which tsyringe needs). Point it at
// the repo's tsconfig instead.
const binDir = path.dirname(fileURLToPath(import.meta.url));
const tsconfig = path.resolve(binDir, "../../../tsconfig.json");

register({ tsconfig });
await import("../src/main.ts");
