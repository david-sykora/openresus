import type { DeviceAction } from "@openresus/protocol";

import { click, dialPress, rotate, snapshotOf } from "./harness.test-support.js";
import { PADS_ON, idleRig } from "./manual-rig.test-support.js";

import type { MetronomeState } from "../metronome/metronome-model.js";
import type { MetronomeSelection } from "../metronome/metronome-step.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";

/** The ids of the rows of the metronome menu from the top (C3-CPR-001). */
export const MENU_ROW_IDS: readonly string[] = [
  "volume",
  "childContinuous",
  "child15to2",
  "child30to2",
  "adultContinuous",
  "adult30to2",
  "off",
];

/** The state of the region `metronome`. */
export function metronomeOf(harness: Harness): MetronomeState {
  return snapshotOf(harness).context.metronome;
}

/** The id of the highlighted row of the open softkey menu, or `undefined` when none is open. */
export function highlightedRow(harness: Harness): string | undefined {
  const menu = snapshotOf(harness).context.ui.softkeyMenu;
  return menu === undefined ? undefined : MENU_ROW_IDS.at(menu.index);
}

/** The `cprMetronome` action of the protocol. */
export type CprMetronomeAction = Extract<DeviceAction, Readonly<Record<"type", "cprMetronome">>>;

/** A `cprMetronome` action without its type and time. */
export type SentPattern = Omit<CprMetronomeAction, "type" | "at">;

function patternOf(action: CprMetronomeAction): SentPattern {
  const { on, ratio, continuous, patient } = action;
  return {
    on,
    ...(ratio === undefined ? {} : { ratio }),
    ...(continuous === undefined ? {} : { continuous }),
    ...(patient === undefined ? {} : { patient }),
  };
}

/** The `cprMetronome` actions that went to the server so far, in order, without their time. */
export function sentPatterns(harness: Harness): readonly SentPattern[] {
  return harness.actions.flatMap((action) =>
    action.type === "cprMetronome" ? [patternOf(action)] : [],
  );
}

/** A tone the machine asked for, with the clock time of the request. */
export interface TimedTone {
  readonly atMs: number;
  readonly id: string;
  readonly gain: number;
}

/**
 * Records the tones from now on with the clock time they were asked for; the returned list grows
 * as the test advances the clock.
 *
 * @param harness - The running machine.
 * @returns The live list.
 */
export function recordTones(harness: Harness): readonly TimedTone[] {
  const tones: TimedTone[] = [];
  harness.actor.on("playTone", (effect) => {
    tones.push({ atMs: harness.clock.now(), id: effect.id, gain: effect.gain });
  });
  return tones;
}

/**
 * The clock times of the tones with an id, counted from `originMs` (the clock time of the start of
 * the test scene, so that the times do not depend on the length of the start-up).
 */
export function timesOf(
  tones: readonly TimedTone[],
  id: string,
  originMs: number,
): readonly number[] {
  return tones.filter((tone) => tone.id === id).map((tone) => tone.atMs - originMs);
}

/** A device in manual mode with the panel drawn, the pads on the patient and optionally a setup. */
export function metronomeRig(options: HarnessOptions = {}): Harness {
  return idleRig(PADS_ON, options);
}

/**
 * Applies a mode with the menu: `Metronome` opens it, the jog dial moves to the row and a press
 * applies it (CP01, CP04, CP05).
 *
 * @param harness - The running machine.
 * @param selection - A mode or `off`.
 */
export function applyMode(harness: Harness, selection: MetronomeSelection): void {
  click(harness, "soft1");
  const menu = snapshotOf(harness).context.ui.softkeyMenu;
  const target = MENU_ROW_IDS.indexOf(selection);
  const detents = (target - (menu?.index ?? 0) + MENU_ROW_IDS.length) % MENU_ROW_IDS.length;
  rotate(harness, 1, detents);
  dialPress(harness);
}
