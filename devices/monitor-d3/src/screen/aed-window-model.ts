import type { Translator } from "@openresus/i18n";

import { aedEnergyOf, countdownSecondsOf } from "../aed/aed-model.js";
import { entryOf } from "../lookup.js";
import { plainText } from "../plain-text.js";
import {
  AED_ADVISED_BAR_HEIGHT,
  AED_ADVISED_BAR_TOP,
  AED_ADVISED_FIRST_TOP,
  AED_ADVISED_SECOND_TOP,
  AED_COUNTDOWN_TOP,
  AED_CPR_FIRST_TOP,
  AED_CPR_SECOND_TOP,
  AED_ENERGY_VALUE_TOP,
  AED_SHOCKS_VALUE_TOP,
  AED_SINGLE_TOP,
} from "./aed-layout.js";
import {
  NOTE_KEYS,
  barFillOf,
  impedanceOf,
  refusalLinesOf,
  textOf,
} from "./manual-window-model.js";
import {
  CHARGED_FIRST_TOP,
  CHARGED_SECOND_TOP,
  DELIVERED_FIRST_TOP,
  DELIVERED_SECOND_TOP,
} from "./therapy-layout.js";

import type { AedPhase, AedState } from "../aed/aed-model.js";
import type { MachineContext } from "../machine/context.js";
import type { MessageKey } from "../messages/message-catalogue.js";
import type { ImpedanceView, InfoLineView, PromptLineView } from "./manual-window-model.js";

/** The pictograms below the `AED` label (D3-AED-013): the pads tile of 07 (`shock`) and three line drawings. */
export type AedPictogramId = "cable" | "pads" | "shock" | "cpr";

/** The CPR countdown: `m:ss` in `cprCountdown` under the two lines (D3-AED-018). */
export interface CountdownView {
  readonly text: string;
  readonly capTop: number;
}

/** What the AED window draws besides its frame and the `AED` label (06). */
export interface AedWindowView {
  readonly lines: readonly PromptLineView[];
  readonly pictogram: AedPictogramId | undefined;
  /** The filled width of the charge bar in px, 0 to 400; `undefined` while no bar shows (D3-AED-017). */
  readonly barFillPx: number | undefined;
  /** The top and the height of the charge bar inside its outline, the top from the top of the window. */
  readonly barTop: number;
  readonly barHeight: number;
  readonly countdown: CountdownView | undefined;
  /** `Energy:` with the AED energy of the next shock; its value is drawn in the charged colour from charge done to the end of `shockDelivered` (D3-AED-016). */
  readonly energy: InfoLineView;
  readonly shocks: InfoLineView;
  readonly impedance: ImpedanceView | undefined;
  /** The top of each info value, `Shocks:` above `Energy:` (D3-AED-015). */
  readonly shocksTop: number;
  readonly energyTop: number;
}

/** The pictogram of each state (D3-AED-013). */
const PICTOGRAMS: Readonly<Record<AedPhase, AedPictogramId | undefined>> = {
  connectCable: "cable",
  applyPads: "pads",
  analyzing: undefined,
  shockAdvised: undefined,
  charging: undefined,
  charged: "shock",
  shockDelivered: undefined,
  impedanceHigh: undefined,
  noShock: undefined,
  nsaMonitor: undefined,
  cpr: "cpr",
};

/** The cap tops of the lines of each state (OQ-2455); the refusal wraps by its width (`refusalLinesOf`). */
const TOPS: Readonly<Record<AedPhase, readonly number[]>> = {
  connectCable: [AED_SINGLE_TOP],
  applyPads: [AED_SINGLE_TOP],
  analyzing: [CHARGED_FIRST_TOP, CHARGED_SECOND_TOP],
  shockAdvised: [AED_ADVISED_FIRST_TOP, AED_ADVISED_SECOND_TOP],
  charging: [AED_ADVISED_FIRST_TOP, AED_ADVISED_SECOND_TOP],
  charged: [CHARGED_FIRST_TOP, CHARGED_SECOND_TOP],
  shockDelivered: [DELIVERED_FIRST_TOP, DELIVERED_SECOND_TOP],
  impedanceHigh: [],
  noShock: [AED_SINGLE_TOP],
  nsaMonitor: [AED_SINGLE_TOP],
  cpr: [AED_CPR_FIRST_TOP, AED_CPR_SECOND_TOP],
};

/** The remaining time of the CPR status as `m:ss` (D3-AED-078). */
function countdownTextOf(aed: AedState, nowMs: number): string {
  const seconds = countdownSecondsOf((aed.endsAtMs ?? nowMs) - nowMs);
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The look of the line of a key: the small grey note, the regular second line of the charging display (D3-AED-017) or the bold prompt. */
function lookOf(key: MessageKey): PromptLineView["look"] {
  if (NOTE_KEYS.includes(key)) {
    return "note";
  }
  return key === "chargingTo" ? "subPrompt" : "prompt";
}

/** The lines of the prompt: one per catalogue entry; `{n}` is the energy being charged and the energy delivered with one decimal (D3-AED-049). */
function linesOf(
  keys: readonly MessageKey[],
  aed: AedState,
  energyJ: number,
  i18n: Translator,
): readonly PromptLineView[] {
  const texts = keys.map((key) =>
    textOf(
      key,
      i18n,
      key === "energyDelivered" ? (aed.deliveredJ?.toFixed(1) ?? "") : String(energyJ),
    ),
  );
  if (aed.phase === "impedanceHigh") {
    return refusalLinesOf(texts[0] ?? "");
  }
  const tops = entryOf(TOPS, aed.phase);
  return texts.map((text, index) => ({
    text,
    capTop: tops.at(index) ?? 0,
    look: lookOf(keys.at(index) ?? "analyzing"),
  }));
}

/**
 * The AED window contents (06) from the machine context, the keys of the prompt the message model
 * selected, the clock and the language: a pure function of them (UI-41).
 *
 * @param context - The context of the machine.
 * @param keys - The keys the message model selected for the therapy prompt (D3-MSG-005).
 * @param nowMs - The session clock.
 * @param i18n - The translator of the screen language.
 * @returns The contents, or `undefined` outside AED mode.
 */
export function aedWindowOf(
  context: MachineContext,
  keys: readonly MessageKey[],
  nowMs: number,
  i18n: Translator,
): AedWindowView | undefined {
  const { aed, charge, shocks } = context.therapy;
  if (aed === undefined) {
    return undefined;
  }
  const nextJ = aedEnergyOf(context.profile.aed, context.traineeSettings.category, shocks);
  const advised = aed.phase === "shockAdvised" || aed.phase === "charging";
  return {
    lines: linesOf(keys, aed, charge?.energyJ ?? nextJ, i18n),
    pictogram: entryOf(PICTOGRAMS, aed.phase),
    barFillPx: advised ? (charge === undefined ? 0 : barFillOf(charge, nowMs)) : undefined,
    barTop: AED_ADVISED_BAR_TOP,
    barHeight: AED_ADVISED_BAR_HEIGHT,
    countdown:
      aed.phase === "cpr"
        ? { text: countdownTextOf(aed, nowMs), capTop: AED_COUNTDOWN_TOP }
        : undefined,
    energy: {
      label: plainText(i18n, "device.monitorD3.screen.energy"),
      value: `${String(nextJ)}J`,
      charged: charge?.phase === "charged" || aed.phase === "shockDelivered",
    },
    shocks: {
      label: plainText(i18n, "device.monitorD3.screen.shocks"),
      value: String(shocks),
      charged: false,
    },
    impedance: impedanceOf(context),
    shocksTop: AED_SHOCKS_VALUE_TOP,
    energyTop: AED_ENERGY_VALUE_TOP,
  };
}
