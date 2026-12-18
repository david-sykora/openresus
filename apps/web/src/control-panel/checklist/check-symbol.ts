import type { CriterionState } from "@openresus/timeline";

/**
 * The symbol in the check box of a task or a criterion: ✓ for met, ✗ for not met, none for not
 * done. The accessible name of the row or the box gives the state in words.
 *
 * @param state - The state of the task or the criterion.
 * @returns The symbol; empty for not done.
 */
export function checkSymbol(state: CriterionState): string {
  switch (state) {
    case "met":
      return "✓";
    case "notMet":
      return "✗";
    case "notDone":
      return "";
    default: {
      const unexpected: never = state;
      return unexpected;
    }
  }
}
