import path from "node:path";
import { styleText } from "node:util";
import { CandidateFileLister, FS, type FileSystem, naturalOrder, RenameSessionStore } from "@anidb-namer/core";
import { flowResult, reaction } from "mobx";
import ProgressBar from "progress";
import { inject, injectable } from "tsyringe";
import { AnimePicker } from "./anime-picker.ts";
import { ArgsParser, type CliMode, USAGE } from "./args-parser.ts";
import { ReviewPrompt } from "./review-prompt.ts";

@injectable()
export class Cli {
  constructor(
    @inject(ArgsParser) private argsParser: ArgsParser,
    @inject(AnimePicker) private animePicker: AnimePicker,
    @inject(ReviewPrompt) private reviewPrompt: ReviewPrompt,
    @inject(RenameSessionStore) private session: RenameSessionStore,
    @inject(CandidateFileLister) private fileLister: CandidateFileLister,
    @inject(FS) private fs: FileSystem,
  ) {}

  async run(argv: string[]): Promise<void> {
    try {
      await this.runParsed(argv);
    } finally {
      this.session.dispose();
    }
  }

  private async runParsed(argv: string[]): Promise<void> {
    const parsed = this.argsParser.parse(argv);
    if (parsed.kind === "help") {
      console.log(USAGE);
      return;
    }
    const { args } = parsed;
    const { mode } = args;

    // Check the files (and --eps counts) before touching AniDB, so mistakes fail fast.
    await this.loadOverridePlan(mode);

    const anime = await this.animePicker.pick(args.anime, { forceSearch: args.forceSearch });
    if (!anime) {
      console.log("Cancelled.");
      return;
    }

    if (mode.kind === "folder") {
      await flowResult(this.session.loadFolder(path.resolve(mode.folder), mode.epOffset));
    }
    this.reportSkipped();
    this.reportOffsetHint();
    if (this.session.seriesEntries.length === 0) {
      console.log("No files matched this anime. Use --ep or --eps to pick files by hand.");
      return;
    }

    // There are no checkboxes here: leaving a file out means clearing its episode.
    this.session.selectSeries();
    const confirmed = await this.reviewPrompt.review();
    if (!confirmed) {
      console.log("Cancelled; nothing renamed.");
      return;
    }

    if (args.dryRun) {
      this.printPlan();
      return;
    }
    await this.apply();
  }

  /** --ep / --eps plans don't depend on the anime, so they're loaded (and checked) up front. */
  private async loadOverridePlan(mode: CliMode): Promise<void> {
    if (mode.kind === "folder") {
      const stat = await this.statOrThrow(mode.folder);
      if (!stat.isDirectory()) {
        throw new Error(`Not a folder: ${mode.folder} (use --ep to rename a single file)`);
      }
      return;
    }
    if (mode.kind === "single") {
      const file = path.resolve(mode.file);
      await this.requireFile(file);
      this.session.loadSingle(file, mode.episode);
      return;
    }
    const files = await this.rangeFiles(mode.targets);
    this.session.loadRange(files, mode.range);
  }

  /** --eps takes either a single folder or a list of files. */
  private async rangeFiles(targets: string[]): Promise<string[]> {
    const [first] = targets;
    if (targets.length === 1 && first !== undefined) {
      const stat = await this.statOrThrow(first);
      if (stat.isDirectory()) {
        return this.fileLister.list(first);
      }
    }
    const files = targets.map((target) => path.resolve(target));
    for (const file of files) {
      await this.requireFile(file);
    }
    files.sort(naturalOrder.compare);
    return files;
  }

  private async requireFile(file: string): Promise<void> {
    const stat = await this.statOrThrow(file);
    if (!stat.isFile()) {
      throw new Error(`Not a file: ${file}`);
    }
  }

  private async statOrThrow(target: string) {
    try {
      return await this.fs.stat(target);
    } catch {
      throw new Error(`No such file or folder: ${target}`);
    }
  }

  private reportSkipped(): void {
    const { skipped } = this.session;
    if (skipped.length === 0) {
      return;
    }
    console.log(styleText("yellow", `${skipped.length} file(s) don't look like this series and were left out:`));
    for (const file of skipped) {
      console.log(`  ${path.basename(file)}`);
    }
    console.log(styleText("dim", "  (use --ep / --eps to include them)"));
  }

  private reportOffsetHint(): void {
    const { offsetSuggestion, parsedEpisodes, anime } = this.session;
    if (offsetSuggestion === null || !anime) {
      return;
    }
    const parsedLow = Math.min(...parsedEpisodes);
    const parsedHigh = Math.max(...parsedEpisodes);
    const anidbLow = anime.episodes[0]?.number;
    const anidbHigh = anime.episodes.at(-1)?.number;
    const message =
      `Parsed episodes ${parsedLow}-${parsedHigh} but AniDB has ${anidbLow}-${anidbHigh}; ` +
      `try --ep-offset=${offsetSuggestion}`;
    console.log(styleText("yellow", message));
  }

  private printPlan(): void {
    console.log("Dry run; these renames would happen:");
    this.session.entries.forEach((entry, index) => {
      const target = this.session.targetFor(index);
      if (target) {
        console.log(`  ${path.basename(entry.source)} -> ${target.name}`);
      }
    });
  }

  private async apply(): Promise<void> {
    const bar = new ProgressBar("Renaming [:bar] :current/:total", {
      total: this.session.selectedEntries.length,
      width: 30,
    });
    const stopProgress = reaction(
      () => this.session.applyProgress?.done ?? 0,
      (done) => bar.update(done / bar.total),
    );
    let result;
    try {
      result = await flowResult(this.session.apply());
    } finally {
      stopProgress();
    }

    console.log(styleText("green", `Renamed ${result.renamed.length} file(s).`));
    for (const { file, reason } of result.skipped) {
      console.log(styleText("yellow", `  skipped ${path.basename(file)}: ${reason}`));
    }
  }
}
