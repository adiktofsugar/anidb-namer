import prompts, { type PromptObject } from "prompts";
import { injectable } from "tsyringe";

/**
 * Wraps `prompts` so cancelling (Escape / Ctrl-C) is always reported as null. Left alone,
 * prompts still hands back the highlighted value on abort, e.g. for autocomplete and confirm.
 */
@injectable()
export class Prompter {
  async ask<T>(question: Omit<PromptObject<"value">, "name"> & Record<string, unknown>): Promise<T | null> {
    let cancelled = false;
    const answers = await prompts(
      { ...question, name: "value" },
      {
        onCancel: () => {
          cancelled = true;
          // Returning false stops prompts from continuing to any further questions.
          return false;
        },
      },
    );
    if (cancelled || answers.value === undefined) {
      return null;
    }
    // Untyped boundary: prompts answers are `any`.
    return answers.value as T;
  }
}
