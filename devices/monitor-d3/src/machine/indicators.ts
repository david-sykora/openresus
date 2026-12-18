import { serviceCrossLit } from "../power/service-indicator.js";
import { alarmDriveOf } from "./alarm-drive.js";
import { isSwitchedOn, modeOf } from "./selectors.js";
import { shockLightOf, shockLitAt } from "./shock-light.js";

import type { LampDrive } from "./alarm-drive.js";
import type { MachineSnapshot } from "./selectors.js";

/** The colour of the battery indicator: unlit, or a green or amber bar (D3-CTL-071, D3-PWR-061). */
export type BatteryLedColour = "off" | "green" | "amber";

/** The indicators and key lights of the front face at one instant (01 "Indicators and key lights", 03 "Indicators"). */
export interface Indicators {
  /** `ledAc`: a green bar while mains is on, in every power state (D3-PWR-060). */
  readonly ledAc: boolean;
  /** `ledBattery` (D3-PWR-061). */
  readonly ledBattery: BatteryLedColour;
  /** `ledService`: the red cross is lit in this phase of its flashing (D3-PWR-062). */
  readonly ledService: boolean;
  /** `ledOk`: the green tick (D3-PWR-063). */
  readonly ledOk: boolean;
  /** `alarmLamp` (D3-PWR-012, D3-PWR-064, D3-CTL-070): the lamp test, otherwise the alarm drive point. */
  readonly lamp: LampDrive;
  /** `keyBacklight`: the symbols of `nibp`, `alarmPause`, `event` and `menu` are backlit (D3-CTL-075). */
  readonly keyBacklight: boolean;
  /** `alarmPauseLight`: the Alarm Pause cap is lit red (D3-CTL-074). */
  readonly alarmPauseLit: boolean;
  /** `shockLight`: the Shock key is in a lit phase of its flashing (D3-CTL-073). */
  readonly shockLit: boolean;
}

/** The lamp unlit. */
const UNLIT_LAMP: LampDrive = { colour: "none", flashing: false };

/**
 * The alarm lamp: yellow, then red during the lamp test, nothing else (D3-PWR-012); afterwards the
 * drive point of the alarm system (D3-CTL-070); unlit in `off`, `noPower`, `starting` and
 * `shuttingDown` (D3-PWR-064).
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The session clock: a flashing lamp is lit in the phases of its level.
 * @returns The colour of the lamp and whether it flashes.
 */
export function lampOf(snapshot: MachineSnapshot, nowMs: number): LampDrive {
  if (snapshot.matches({ on: { phase: { lampTest: "yellow" } } })) {
    return { colour: "yellow", flashing: false };
  }
  if (snapshot.matches({ on: { phase: { lampTest: "red" } } })) {
    return { colour: "red", flashing: false };
  }
  return snapshot.matches({ on: { phase: "running" } })
    ? alarmDriveOf(snapshot, nowMs).lamp
    : UNLIT_LAMP;
}

/** The battery indicator by the supply (D3-PWR-061). */
function batteryLedOf(snapshot: MachineSnapshot): BatteryLedColour {
  const { battery, mains } = snapshot.context;
  if (battery === "absent") {
    return "off";
  }
  if (mains) {
    return battery < 100 ? "amber" : "green";
  }
  return isSwitchedOn(snapshot) ? "green" : "off";
}

/**
 * The indicators and key lights at a time. `ledService` flashes from the moment its condition
 * began (D3-PWR-062, OQ-2402) and so needs the clock; the other indicators follow the state.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The session clock.
 * @returns What the front face lights.
 */
export function indicatorsOf(snapshot: MachineSnapshot, nowMs: number): Indicators {
  const { mains, serviceFlashFrom } = snapshot.context;
  const flashing = serviceFlashFrom !== undefined;
  return {
    ledAc: mains,
    ledBattery: batteryLedOf(snapshot),
    ledService: serviceFlashFrom !== undefined && serviceCrossLit(serviceFlashFrom, nowMs),
    ledOk: (mains || isSwitchedOn(snapshot)) && !flashing,
    lamp: lampOf(snapshot, nowMs),
    keyBacklight: snapshot.matches("on") && modeOf(snapshot) !== "aed",
    alarmPauseLit: alarmDriveOf(snapshot, nowMs).pauseBacklight,
    shockLit: shockLitAt(shockLightOf(snapshot), nowMs),
  };
}
