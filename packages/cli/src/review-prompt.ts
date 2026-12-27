import path from "node:path";
import { styleText } from "node:util";
import { RenameSessionStore } from "@anidb-namer/core";
import { inject, injectable } from "tsyringe";
import { Prompter } from "./prompter.ts";

type ReviewChoice = { action: "edit"; index: number } | { action: "apply" } | { action: "cancel" };

/**
 * Terminal UI over `RenameSessionStore`: shows every planned rename and lets the user fix
 * episode numbers until they apply (true) or cancel (false).
 */
@injectable()
export class ReviewPrompt {
  constructor(
    @inject(RenameSessionStore) private session: RenameSessionStore,
    @inject(Prompter) private prompter: Prompter,
  ) {}

  async review(): Promise<boolean> {
    let cursor = 0;

    while (true) {
      // Problems include "target already exists", which needs a disk check.
      await this.session.whenTargetsChecked();
      const choice = await this.choose(cursor);

      if (choice.action === "cancel") {
        return false;
      }
      if (choice.action === "apply") {
        if (this.session.hasDuplicates) {
          console.log(styleText("red", "Two or more files would get the same name; fix those (marked ⚠) first."));
          continue;
        }
        return true;
      }

      cursor = choice.index;
      const episode = await this.askEpisode(choice.index);
      this.session.setEpisode(choice.index, episode);
    }
  }

  private async choose(cursor: number): Promise<ReviewChoice> {
    const { entries, problems } = this.session;
    const entryChoices = entries.flatMap((entry, index) => {
      if (!entry.isSelected) {
        return [];
      }
      const original = path.basename(entry.source);
      const target = this.session.targetFor(index);
      const entryProblems = problems.get(entry.source) ?? [];
      const marker = entryProblems.length > 0 ? "⚠ " : "  ";
      const missingText = entry.episode === null ? "(no episode)" : `(no episode ${entry.episode})`;
      const targetText = target?.name ?? styleText("dim", missingText);
      const value: ReviewChoice = { action: "edit", index };
      const choice = {
        title: `${marker}${original} -> ${targetText}`,
        description: entryProblems.map((problem) => problem.message).join("; ") || undefined,
        value,
      };
      return [choice];
    });
    const applyChoice: ReviewChoice = { action: "apply" };
    const cancelChoice: ReviewChoice = { action: "cancel" };
    const choices = [
      ...entryChoices,
      { title: styleText("green", "✔ Apply renames"), value: applyChoice },
      { title: styleText("red", "✖ Cancel"), value: cancelChoice },
    ];

    const terminalRows = process.stdout.rows ?? 24;
    const choice = await this.prompter.ask<ReviewChoice>({
      type: "select",
      message: "Select a file to change its episode, or apply",
      choices,
      initial: cursor,
      // Supported by prompts' select, though @types/prompts doesn't list it.
      optionsPerPage: Math.max(5, terminalRows - 4),
      hint: "↑/↓ to move, enter to select",
    });
    return choice ?? cancelChoice;
  }

  private async askEpisode(index: number): Promise<number | null> {
    const entry = this.session.entries[index];
    if (!entry) {
      return null;
    }
    const filename = path.basename(entry.source);
    const answer = await this.prompter.ask<string>({
      type: "text",
      message: `Episode for ${filename} (blank to leave it out)`,
      initial: entry.episode === null ? "" : String(entry.episode),
      validate: (text: string) => text.trim() === "" || /^[1-9]\d*$/.test(text.trim()) || "Enter an episode number",
    });
    // Escape keeps the old value.
    if (answer === null) {
      return entry.episode;
    }
    const trimmed = String(answer).trim();
    return trimmed === "" ? null : Number(trimmed);
  }
}
