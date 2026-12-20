#!/usr/bin/env node
// Runs the TypeScript source through tsx, so `npm link` gives a working `anidb-name`
// without tsx being installed globally.
import { register } from "tsx/esm/api";

register();
await import("../src/main.ts");
