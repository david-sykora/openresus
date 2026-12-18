import type { ShockOutcome } from "@openresus/protocol";

import { formatter, presetLabel, rhythmLabel } from "./formatter-support.js";

import type { EntryFormatter, RowEntryType, Translate } from "./formatter-support.js";

/** The entry types about the outcome of a shock. */
type ShockOutcomeRowType = Extract<RowEntryType, "setNextShockOutcome" | "shockOutcomeApplied">;

/** The outcome in words: "no change", the preset, or the rhythm with its rate. */
function outcomeText(t: Translate, outcome: ShockOutcome): string {
  switch (outcome.kind) {
    case "unchanged":
      return t("controlPanel.debriefing.entry.shockOutcomeUnchanged");
    case "preset":
      return presetLabel(t, outcome.presetId);
    case "rhythm": {
      const rhythm = rhythmLabel(t, outcome.rhythmId);
      return outcome.rateBpm === undefined
        ? rhythm
        : t("controlPanel.debriefing.entry.shockOutcomeRhythmRate", {
            rhythm,
            rate: outcome.rateBpm,
          });
    }
    default: {
      const unexpected: never = outcome;
      return unexpected;
    }
  }
}

/** Formatters of the entries about the outcome of the next shock. */
export const SHOCK_OUTCOME_FORMATTERS: Readonly<Record<ShockOutcomeRowType, EntryFormatter>> = {
  setNextShockOutcome: formatter("setNextShockOutcome", ({ t }, entry) => {
    const { outcome } = entry.payload;
    return outcome === null
      ? t("controlPanel.debriefing.entry.setNextShockOutcomeCleared")
      : t("controlPanel.debriefing.entry.setNextShockOutcome", {
          outcome: outcomeText(t, outcome),
        });
  }),
  shockOutcomeApplied: formatter("shockOutcomeApplied", (context, entry) => {
    const { t } = context;
    const { shockSeq, outcome } = entry.payload;
    const number = context.shockNumberOf?.(shockSeq);
    const text = outcomeText(t, outcome);
    return number === undefined
      ? t("controlPanel.debriefing.entry.shockOutcomeAppliedUnnumbered", { outcome: text })
      : t("controlPanel.debriefing.entry.shockOutcomeApplied", { number, outcome: text });
  }),
};
