import type { Translator } from "@openresus/i18n";

import { importRefusalText } from "./import-refusal-text.js";

import type { InvalidOutcome, ImportOutcome } from "./import-request.js";

/** A file with problems: what the error block lists (SI-65). */
export interface InvalidFileProblem {
  readonly kind: "invalid";
  readonly fileName: string;
  /** At most 20 problems. */
  readonly problems: InvalidOutcome["problems"];
  /** How many more problems the server found and did not list. */
  readonly more: number;
}

/** A refused or unreadable upload: one alert line in the block (SI-66). */
export interface RefusedProblem {
  readonly kind: "refused";
  readonly text: string;
}

/** What the block says about the last upload: the problems of the file, or one line. */
export type ImportProblem = InvalidFileProblem | RefusedProblem;

/** One alert line. */
function line(text: string): RefusedProblem {
  return { kind: "refused", text };
}

/**
 * What the block says about the outcome of an upload (SI-65, SI-66): the problems of an invalid file, one
 * line for a file that is too large or cannot be read, the words of the refusal for a refused import;
 * nothing for an imported scenario.
 *
 * @param translator - The page translator.
 * @param outcome - What the upload came to.
 * @param models - The connected models, joined by the list format of the language, for the refusal of a monitor.
 */
export function problemOfOutcome(
  translator: Translator,
  outcome: ImportOutcome,
  models: string,
): ImportProblem | undefined {
  switch (outcome.kind) {
    case "imported":
      return undefined;
    case "invalid":
      return {
        kind: "invalid",
        fileName: outcome.fileName,
        problems: outcome.problems,
        more: outcome.more,
      };
    case "tooLarge":
      return line(translator.t("controlPanel.preparation.scenario.import.tooLarge"));
    case "unreadable":
      return line(translator.t("controlPanel.preparation.scenario.import.unreadable"));
    case "refused":
      return line(importRefusalText(translator, outcome.refusal, models));
    default: {
      const unexpected: never = outcome;
      return unexpected;
    }
  }
}
