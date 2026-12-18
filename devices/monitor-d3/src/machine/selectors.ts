import type { MonitorD3Mode, MonitorD3SetupProfile, MonitorD3Status } from "@openresus/protocol";

import { nibpStatusOf } from "../nibp/nibp-signals.js";
import {
  batterySymbolOf as symbolOfBattery,
  depletedHolds,
  lowBatteryHolds,
  noBatteryHolds,
} from "../power/battery.js";
import { formatDateTime } from "../screen/date-time.js";
import { modeEnteredAt } from "./access.js";
import { MODE_POSITIONS } from "./events.js";
import { pacerStatusPartOf } from "./pacer-selectors.js";
import { therapyStatusPartOf } from "./therapy-selectors.js";

import type { BatterySymbol } from "../power/battery.js";
import type { RowId } from "../screen/mode-layout.js";
import type { EventMarkRecord } from "./context.js";
import type { monitorD3Machine } from "./monitor-d3-machine.js";
import type { SnapshotFrom } from "xstate";

export { categoryOf } from "./context-holder.js";
export type { ContextHolder } from "./context-holder.js";

/** The state of the MonitorD3 machine. */
export type MachineSnapshot = SnapshotFrom<typeof monitorD3Machine>;

/** The power states of 03-power-and-setup. */
export type PowerState = "off" | "noPower" | "starting" | "on" | "shuttingDown";

/** The palettes of the screen (D3-SET-020, D3-PWR-092, D3-SCR-085). */
export type PaletteId = "fullColour" | "highContrast";

/** What the screen surface shows (D3-PWR-010, D3-PWR-020, D3-PWR-023, D3-SCR-084). */
export type ScreenView = "dark" | "splash" | "main" | "countdown" | "closing";

/** The power conditions of the battery while the main screen shows (D3-PWR-044, D3-PWR-045, D3-PWR-048). */
export interface BatteryConditions {
  /** `Low Battery`: presented by the alarm system (`lowBattery`). */
  readonly lowBattery: boolean;
  /** `No Battery`: presented by the alarm system (`noBattery`). */
  readonly noBattery: boolean;
  /** The depleted condition: the dialog `batteryDepleted` exists in the model (D3-PWR-045). */
  readonly depleted: boolean;
}

/**
 * The power state of the machine.
 *
 * @param snapshot - The state of the machine.
 * @returns The power state.
 */
export function powerStateOf(snapshot: MachineSnapshot): PowerState {
  const states = ["on", "starting", "shuttingDown", "noPower"] as const;
  return states.find((state) => snapshot.matches(state)) ?? "off";
}

/**
 * Whether the device is switched on in the sense of 03: `starting`, `on` or `shuttingDown`, the
 * closing phase included. The indicators follow it (D3-PWR-061, D3-PWR-063).
 *
 * @param snapshot - The state of the machine.
 * @returns `true` while switched on.
 */
export function isSwitchedOn(snapshot: MachineSnapshot): boolean {
  return powerStateOf(snapshot) !== "off" && powerStateOf(snapshot) !== "noPower";
}

/**
 * Whether the device counts as powered for the status (D3-PWR-094): from the switch-on turn until
 * `powerChanged { on: false }`, which the closing phase sends at its start.
 *
 * @param snapshot - The state of the machine.
 * @returns `true` in `starting`, `on` and the countdown.
 */
export function isPowered(snapshot: MachineSnapshot): boolean {
  return isSwitchedOn(snapshot) && !snapshot.matches({ shuttingDown: "closing" });
}

/**
 * The mode the device runs in: the mode region while `on`, and while `starting` the mode it will
 * enter (`modeEnteredAt`: the mode of the knob, or Monitor mode while the therapy access asks
 * first, D3-PWR-070); none in the other states (the mode is left at the start of the countdown,
 * D3-PWR-021).
 *
 * @param snapshot - The state of the machine.
 * @returns The mode, or `undefined`.
 */
export function modeOf(snapshot: MachineSnapshot): MonitorD3Mode | undefined {
  const { knob } = snapshot.context;
  if (snapshot.matches("starting")) {
    return modeEnteredAt(knob, snapshot.context.profile);
  }
  return snapshot.matches("on")
    ? MODE_POSITIONS.find(
        (position): position is MonitorD3Mode =>
          position !== "off" && snapshot.matches({ on: { mode: position } }),
      )
    : undefined;
}

/**
 * What the screen surface shows: dark in `off` and `noPower`, the splash while `starting`, the main
 * screen while `on`, and the countdown and closing screens of the switch-off delay.
 *
 * @param snapshot - The state of the machine.
 * @returns The view.
 */
export function screenViewOf(snapshot: MachineSnapshot): ScreenView {
  switch (powerStateOf(snapshot)) {
    case "starting":
      return "splash";
    case "on":
      return "main";
    case "shuttingDown":
      return snapshot.matches({ shuttingDown: "closing" }) ? "closing" : "countdown";
    case "off":
    case "noPower":
      return "dark";
  }
}

/**
 * The count of the switch-off countdown (D3-PWR-020): 10 at its start, down to 1.
 *
 * @param snapshot - The state of the machine.
 * @returns The count shown as `<n> s`.
 */
export function countdownOf(snapshot: MachineSnapshot): number {
  return snapshot.context.countdown;
}

/**
 * The palette in force (D3-SET-020, D3-PWR-092): the trainee settings give it, the profile at
 * switch-on.
 *
 * @param snapshot - The state of the machine.
 * @returns The palette.
 */
export function paletteOf(snapshot: MachineSnapshot): PaletteId {
  return snapshot.context.traineeSettings.highContrast ? "highContrast" : "fullColour";
}

/**
 * The brightness level in force, 1 to 10 (D3-SET-021): the trainee settings give it, the profile at
 * switch-on; the screen draws the overlay of D3-SCR-079 from it.
 *
 * @param snapshot - The state of the machine.
 * @returns The level.
 */
export function brightnessOf(snapshot: MachineSnapshot): number {
  return snapshot.context.traineeSettings.brightness;
}

/**
 * The session time at which a waveform row was created, the origin of its sweep (D3-SCR-118): the
 * switch-on turn, or the mode change that added the row. A row keeps its origin while it stays on
 * the screen through mode changes (D3-SCR-020).
 *
 * @param snapshot - The state of the machine.
 * @param id - The row.
 * @returns The origin in session time.
 */
export function rowOriginOf(snapshot: MachineSnapshot, id: RowId): number {
  const { [id]: origin } = snapshot.context.rowOrigins;
  return origin ?? snapshot.context.missionStartedAt;
}

/**
 * The language of the device texts (D3-SET-007, D3-SET-010): `general.language` of the profile in
 * force. A profile applied while the device is switched on waits, so the language changes at the
 * next switch-on; the host follows the profile id of the status.
 *
 * @param snapshot - The state of the machine.
 * @returns `en`, `cs` or `uk`.
 */
export function languageOf(
  snapshot: MachineSnapshot,
): MonitorD3SetupProfile["general"]["language"] {
  return snapshot.context.profile.general.language;
}

/**
 * Whether the pads cable is plugged in (D3-SET-042): the instructor's condition, else
 * `simulation.therapyCable`.
 *
 * @param snapshot - The state of the machine.
 * @returns `true` while the cable is connected.
 */
export function therapyCableConnected(snapshot: MachineSnapshot): boolean {
  return snapshot.context.therapyCable;
}

/**
 * The battery symbol state by the charge only (D3-PWR-043, D3-SCR-028).
 *
 * @param snapshot - The state of the machine.
 * @returns `absent`, `empty` or `level1` to `level5`.
 */
export function batterySymbolOf(snapshot: MachineSnapshot): BatterySymbol {
  return symbolOfBattery(snapshot.context.battery);
}

/**
 * The battery conditions of D3-PWR-044, D3-PWR-045 and D3-PWR-048. They are evaluated from the
 * moment the main screen appears and not in the other power states (D3-PWR-050); the depleted one
 * is the state of the dialog region, which also runs the 180 s.
 *
 * @param snapshot - The state of the machine.
 * @returns The three conditions.
 */
export function batteryConditionsOf(snapshot: MachineSnapshot): BatteryConditions {
  const { battery, mains } = snapshot.context;
  const evaluated = snapshot.matches("on");
  return {
    lowBattery: evaluated && lowBatteryHolds(battery, mains),
    noBattery: evaluated && noBatteryHolds(battery),
    depleted:
      evaluated &&
      snapshot.matches({ on: { battery: "depleted" } }) &&
      depletedHolds(battery, mains),
  };
}

/**
 * Whether the depleted dialog `batteryDepleted` is in the model (D3-PWR-045, D3-PWR-046): it
 * has the dialog place of the message model and takes no input.
 *
 * @param snapshot - The state of the machine.
 * @returns `true` while the depleted condition holds on the main screen.
 */
export function batteryDepletedDialog(snapshot: MachineSnapshot): boolean {
  return batteryConditionsOf(snapshot).depleted;
}

/**
 * Whether the Not Implemented notice is shown (D3-MSG-013, D3-OPT-001): the notice region of the
 * machine, which runs only while the main screen shows.
 *
 * @param snapshot - The state of the machine.
 * @returns `true` for 3.0 s from the last trigger.
 */
export function noticeShown(snapshot: MachineSnapshot): boolean {
  return snapshot.matches({ on: { notice: "shown" } });
}

/**
 * The marked event while it shows (D3-EVT-009): the region `mark` is `shown` for 5 s from the last mark.
 *
 * @param snapshot - The state of the machine.
 * @returns The mark, or `undefined` before the first mark and after its 5 s.
 */
export function markShownOf(snapshot: MachineSnapshot): EventMarkRecord | undefined {
  return snapshot.matches({ on: { mark: "shown" } }) ? snapshot.context.mark : undefined;
}

/**
 * The runtime of the mission in ms from the switch-on turn (D3-PWR-090); it counts during the start-up too.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The session clock.
 * @returns The runtime, never negative.
 */
export function missionRuntimeMs(snapshot: MachineSnapshot, nowMs: number): number {
  return Math.max(0, nowMs - snapshot.context.missionStartedAt);
}

/**
 * The wall clock time of a session time (D3-SET-060): what the formatters of the date and the time of
 * day take.
 *
 * @param snapshot - The state of the machine.
 * @param atMs - A time of the session clock.
 * @returns The wall clock time in milliseconds since the epoch.
 */
export function wallTimeOf(snapshot: MachineSnapshot, atMs: number): number {
  return atMs + snapshot.context.wallOffsetMs;
}

/**
 * The date and the time of day as one text for the patient information area (D3-PWR-093,
 * D3-SET-013). The profile in force gives the order of the date.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The session clock.
 * @returns For example `2020-08-14 16:08:45`.
 */
export function dateTimeTextOf(snapshot: MachineSnapshot, nowMs: number): string {
  return formatDateTime(wallTimeOf(snapshot, nowMs), snapshot.context.profile.general.dateFormat);
}

/**
 * The status the device reports (D3-PWR-094, D3-SET-001): the profile in force and the pending one,
 * the battery slot and mains at all times, and the mode, the NIBP (`measuring`, `Interval`) and the
 * therapy (`selectedEnergyJ` in Manual Defib mode, `shockCount`, `sync`, D3-MAN-059) while powered.
 *
 * @param snapshot - The state of the machine.
 * @returns The status for the server.
 */
export function statusOf(snapshot: MachineSnapshot): MonitorD3Status {
  const { context } = snapshot;
  const mode = isPowered(snapshot) ? modeOf(snapshot) : undefined;
  return {
    powered: isPowered(snapshot),
    setupProfileId: context.profileId,
    ...(context.pending === undefined ? {} : { pendingSetupProfileId: context.pending.profileId }),
    batteries: { slot1: context.battery },
    mains: context.mains,
    ...(mode === undefined ? {} : { mode }),
    ...(isPowered(snapshot)
      ? {
          nibp: nibpStatusOf(context.nibp, context.traineeSettings.nibp),
          ...therapyStatusPartOf(context),
          ...pacerStatusPartOf(context),
        }
      : {}),
  };
}
