import minimist from "minimist";
import { injectable } from "tsyringe";
import type { EpisodeRange } from "@anidb-namer/core";

export type CliMode =
  | { kind: "folder"; folder: string; epOffset: number }
  | { kind: "single"; file: string; episode: number }
  | { kind: "range"; targets: string[]; range: EpisodeRange };

export interface CliArgs {
  anime: string;
  mode: CliMode;
  forceSearch: boolean;
  dryRun: boolean;
}

export type ParsedArgs = { kind: "help" } | { kind: "run"; args: CliArgs };

export class UsageError extends Error {}

export const USAGE = `Usage:
  anidb-name <anime> <folder>                      auto-match files, review, rename
  anidb-name <anime> --ep <n> <file>               rename one file as episode n
  anidb-name <anime> --eps <a>-<b> <folder|files...>
                                                   give episodes a..b to the files in order

<anime> is an AniDB URL (https://anidb.net/anime/18104), an anime ID, or a name to search for.

Options:
  --ep-offset <n>  subtract n from episode numbers parsed from filenames (folder mode)
  --search         treat <anime> as a name even if it's a number (e.g. "86")
  --dry-run        review the plan but don't rename anything
  -h, --help       show this help`;

const STRING_FLAGS = ["ep", "eps", "ep-offset"];
const BOOLEAN_FLAGS = ["search", "dry-run", "help"];
const KNOWN_FLAGS = new Set([...STRING_FLAGS, ...BOOLEAN_FLAGS, "h"]);

@injectable()
export class ArgsParser {
  parse(argv: string[]): ParsedArgs {
    const unknownFlags: string[] = [];
    const parsed = minimist(argv, {
      string: STRING_FLAGS,
      boolean: BOOLEAN_FLAGS,
      alias: { h: "help" },
      unknown: (arg) => {
        const isFlag = arg.startsWith("-");
        if (isFlag) {
          unknownFlags.push(arg);
        }
        return !isFlag;
      },
    });

    if (parsed.help) {
      return { kind: "help" };
    }
    if (unknownFlags.length > 0) {
      throw new UsageError(`Unknown option: ${unknownFlags.join(", ")}`);
    }
    for (const flag of Object.keys(parsed)) {
      if (flag !== "_" && !KNOWN_FLAGS.has(flag)) {
        throw new UsageError(`Unknown option: --${flag}`);
      }
    }

    const positionals = parsed._.map(String);
    const [anime, ...targets] = positionals;
    if (!anime) {
      throw new UsageError("Missing <anime>");
    }
    const mode = this.parseMode(parsed, targets);
    const args: CliArgs = {
      anime,
      mode,
      forceSearch: Boolean(parsed.search),
      dryRun: Boolean(parsed["dry-run"]),
    };
    return { kind: "run", args };
  }

  private parseMode(parsed: minimist.ParsedArgs, targets: string[]): CliMode {
    const epText = optionalString(parsed.ep, "--ep");
    const epsText = optionalString(parsed.eps, "--eps");
    const offsetText = optionalString(parsed["ep-offset"], "--ep-offset");

    if (epText !== undefined && epsText !== undefined) {
      throw new UsageError("Use either --ep or --eps, not both");
    }
    const isOverride = epText !== undefined || epsText !== undefined;
    if (isOverride && offsetText !== undefined) {
      throw new UsageError("--ep-offset only applies to folder mode; --ep/--eps take AniDB episode numbers");
    }

    if (epText !== undefined) {
      const file = exactlyOne(targets, "--ep takes exactly one <file>");
      const episode = parsePositiveInt(epText, "--ep");
      return { kind: "single", file, episode };
    }
    if (epsText !== undefined) {
      if (targets.length === 0) {
        throw new UsageError("--eps needs a <folder> or one or more files");
      }
      const range = parseRange(epsText);
      return { kind: "range", targets, range };
    }
    const folder = exactlyOne(targets, "Expected exactly one <folder>");
    const epOffset = offsetText === undefined ? 0 : parseNonNegativeInt(offsetText, "--ep-offset");
    return { kind: "folder", folder, epOffset };
  }
}

function optionalString(value: unknown, flag: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (Array.isArray(value)) {
    throw new UsageError(`${flag} given more than once`);
  }
  return String(value);
}

function exactlyOne(targets: string[], message: string): string {
  const [only] = targets;
  if (targets.length !== 1 || only === undefined) {
    throw new UsageError(message);
  }
  return only;
}

function parseNonNegativeInt(text: string, flag: string): number {
  if (!/^\d+$/.test(text)) {
    throw new UsageError(`${flag} must be a whole number, got "${text}"`);
  }
  return Number(text);
}

function parsePositiveInt(text: string, flag: string): number {
  const value = parseNonNegativeInt(text, flag);
  if (value < 1) {
    throw new UsageError(`${flag} must be at least 1`);
  }
  return value;
}

function parseRange(text: string): EpisodeRange {
  const match = /^(\d+)-(\d+)$/.exec(text);
  if (!match) {
    throw new UsageError(`--eps must look like 1-10, got "${text}"`);
  }
  const start = Number(match[1]);
  const end = Number(match[2]);
  if (start < 1 || end < start) {
    throw new UsageError(`--eps range ${text} is backwards or starts below 1`);
  }
  return { start, end };
}
