import type { DeviceAction } from "@openresus/protocol";

import { factoryProfile } from "../setup-profile.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { manualMachine, tap } from "./therapy-rig.test-support.js";

import type { CprSetting } from "../metronome/index.js";
import type { SetupProfile } from "../setup-profile.js";
import type { Harness } from "./harness.test-support.js";

/** The factory profile with the four ratios of the metronome set to one text. */
export function equalRatiosProfile(ratio: string): SetupProfile {
  return {
    ...factoryProfile,
    metronome: {
      ...factoryProfile.metronome,
      adultNoAirwayRatio: ratio,
      adultAirwayRatio: ratio,
      youthNoAirwayRatio: ratio,
      youthAirwayRatio: ratio,
    },
  };
}

/** The factory profile with the ratios of the four settings changed. */
export function ratiosProfile(ratios: Partial<SetupProfile["metronome"]>): SetupProfile {
  return { ...factoryProfile, metronome: { ...factoryProfile.metronome, ...ratios } };
}

/** A Manual device whose menu is closed after CPR has started the metronome. */
export function runningMetronome(profile: SetupProfile = factoryProfile): Harness {
  const harness = manualMachine({}, { setup: profile });
  send(harness, { type: "press.cpr" });
  send(harness, { type: "release.cpr" });
  closeMenu(harness);
  return harness;
}

/** Closes the menu with HOME SCREEN. */
export function closeMenu(harness: Harness): void {
  send(harness, { type: "press.home" });
  send(harness, { type: "release.home" });
}

/** The states of the `metronome` region the tests tell apart. */
export type MetronomeStateName = "off" | "compressions" | "ventilations" | "silenced";

/**
 * Whether the `metronome` region is in a state.
 *
 * @param harness - The running machine.
 * @param name - `off`, `silenced`, or `compressions` / `ventilations` of `running`.
 * @returns True when the state is active.
 */
export function inMetronome(harness: Harness, name: MetronomeStateName): boolean {
  const snapshot = snapshotOf(harness);
  if (name === "compressions" || name === "ventilations") {
    return snapshot.matches({ on: { metronome: { running: name } } });
  }
  return snapshot.matches({ on: { metronome: name } });
}

/** The ID of the highlighted row of the open defined menu. */
export function highlightedRow(harness: Harness): string | undefined {
  const { menu } = snapshotOf(harness).context;
  const level = menu?.kind === "defined" ? menu.state.levels.at(-1) : undefined;
  return level === undefined ? undefined : level.menu.items.at(level.highlighted)?.id;
}

/** The setting the metronome runs with. */
export function settingOf(harness: Harness): CprSetting {
  return snapshotOf(harness).context.metronome.setting;
}

/**
 * Turns the dial to a row of the open `CPR Metronome` menu and presses it.
 *
 * @param harness - The running machine.
 * @param index - The row to select, counted from 0 in list order; the menu opens on the active one.
 */
export function selectRow(harness: Harness, index: number): void {
  tap(harness, "cpr");
  const { menu } = snapshotOf(harness).context;
  const level = menu?.kind === "defined" ? menu.state.levels.at(-1) : undefined;
  const from = level?.highlighted ?? 0;
  const delta = index > from ? 1 : -1;
  for (let step = 0; step < Math.abs(index - from); step += 1) {
    send(harness, { type: "dial.rotate", delta });
  }
  send(harness, { type: "dial.press" });
}

/** The `cprMetronome` actions the machine sent to the server. */
export function cprActions(harness: Harness): readonly DeviceAction[] {
  return harness.actions.filter((action) => action.type === "cprMetronome");
}

/** The texts of the log entries of the metronome. */
export function metronomeLogs(harness: Harness): readonly string[] {
  return harness.logs
    .map((log) => log.text)
    .filter((text) => text.startsWith("Metronome") || text.startsWith("Age-airway"));
}
