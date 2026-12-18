import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { focusOf } from "./input-selectors.js";
import { createRunningRig, withMains } from "./machine-rig.test-support.js";

import type { KeyId } from "./events.js";
import type { MachineRig, RigOptions } from "./machine-rig.test-support.js";

/** What a UI test changes in the factory profile. */
export interface ProfilePatch {
  readonly leadSet?: MonitorD3SetupProfile["ecg"]["leadSet"];
  readonly therapyAccess?: MonitorD3SetupProfile["manual"]["therapyAccess"];
  readonly therapyPassword?: string;
  readonly monitorPara?: MonitorD3SetupProfile["manual"]["monitorPara"];
  readonly language?: MonitorD3SetupProfile["general"]["language"];
  readonly keyVolume?: number;
  readonly brightness?: number;
  /** ECG fields of the profile (D3-SET-100 to D3-SET-116). */
  readonly ecg?: Partial<MonitorD3SetupProfile["ecg"]>;
  /** The HR and PR alarm switches of the profile. */
  readonly alarmSwitches?: AlarmSwitchPatch;
  /** SpO2 fields of the profile (D3-SET-130 to D3-SET-132). */
  readonly spo2?: Partial<MonitorD3SetupProfile["spo2"]>;
  /** CO2 fields of the profile (D3-SET-150 to D3-SET-155). */
  readonly co2?: Partial<MonitorD3SetupProfile["co2"]>;
  /** NIBP fields of the profile (D3-SET-140). */
  readonly nibp?: Partial<MonitorD3SetupProfile["nibp"]>;
  /** Wave fields of the display group (D3-SET-160 to D3-SET-163). */
  readonly display?: Partial<MonitorD3SetupProfile["display"]>;
}

/** The HR and PR alarm switches a test sets. */
export interface AlarmSwitchPatch {
  readonly hr: boolean;
  readonly pr: boolean;
}

/** The alarms group of a profile with the HR and PR switches of a test. */
function alarmsWith(
  base: MonitorD3SetupProfile,
  switches: AlarmSwitchPatch | undefined,
): MonitorD3SetupProfile["alarms"] {
  return {
    ...base.alarms,
    hr: { ...base.alarms.hr, enabled: switches?.hr ?? base.alarms.hr.enabled },
    pr: { ...base.alarms.pr, enabled: switches?.pr ?? base.alarms.pr.enabled },
  };
}

/** The ECG group of a profile with the fields and the lead set of a test. */
function ecgWith(base: MonitorD3SetupProfile, patch: ProfilePatch): MonitorD3SetupProfile["ecg"] {
  return {
    ...base.ecg,
    ...patch.ecg,
    leadSet: patch.leadSet ?? patch.ecg?.leadSet ?? base.ecg.leadSet,
  };
}

/** The manual group of a profile with the access and the auxiliary parameter of a test. */
function manualWith(
  base: MonitorD3SetupProfile,
  patch: ProfilePatch,
): MonitorD3SetupProfile["manual"] {
  return {
    ...base.manual,
    therapyAccess: patch.therapyAccess ?? base.manual.therapyAccess,
    therapyPassword: patch.therapyPassword ?? base.manual.therapyPassword,
    monitorPara: patch.monitorPara ?? base.manual.monitorPara,
  };
}

/** The factory profile with mains on and the changes of a test. */
export function profileWith(patch: ProfilePatch = {}): MonitorD3SetupProfile {
  const base = withMains(true);
  return {
    ...base,
    general: { ...base.general, language: patch.language ?? base.general.language },
    display: {
      ...base.display,
      ...patch.display,
      brightness: patch.brightness ?? base.display.brightness,
    },
    spo2: { ...base.spo2, ...patch.spo2 },
    co2: { ...base.co2, ...patch.co2 },
    nibp: { ...base.nibp, ...patch.nibp },
    ecg: ecgWith(base, patch),
    alarms: alarmsWith(base, patch.alarmSwitches),
    sounds: { ...base.sounds, keyVolume: patch.keyVolume ?? base.sounds.keyVolume },
    manual: manualWith(base, patch),
  };
}

/** A device on a profile, switched on into a mode and past the lamp test. */
export function runningOn(
  position: "monitor" | "manual" | "pacer" | "aed",
  patch: ProfilePatch = {},
  options: RigOptions = {},
): MachineRig {
  return createRunningRig(position, { setup: profileWith(patch), ...options });
}

/** A press and a release of a key, as the host delivers them (D3-CTL-020). */
export function tap(rig: MachineRig, key: KeyId): void {
  rig.send({ type: `press.${key}` });
  rig.send({ type: `release.${key}` });
}

/** Turns the navigation knob by detents: positive is clockwise. */
export function turn(rig: MachineRig, detents: number): void {
  for (let count = 0; count < Math.abs(detents); count += 1) {
    rig.send({ type: detents > 0 ? "navKnob.rotateCw" : "navKnob.rotateCcw" });
  }
}

/** Presses the navigation knob. */
export function press(rig: MachineRig): void {
  rig.send({ type: "navKnob.press" });
}

/** The key tones requested so far, with their volumes. */
export function tones(rig: MachineRig): readonly (number | string | undefined)[] {
  return rig.sound.plays.filter((play) => play.id === "tone-key").map((play) => play.volume);
}

/** The id of the main-screen cursor. */
export function cursorOf(rig: MachineRig): string | undefined {
  return focusOf(rig.snapshot());
}

/** The id of the open panel's menu, or `undefined`. */
export function panelOf(rig: MachineRig): string | undefined {
  return rig.snapshot().context.panel?.menu;
}

/** The focus of the open panel, or `undefined`. */
export function panelFocus(rig: MachineRig): string | undefined {
  return rig.snapshot().context.panel?.focus;
}

/** The ids of the cursor in the order of the knob, collected by turning clockwise until the first one comes back. */
export function cursorOrder(rig: MachineRig): readonly string[] {
  const start = cursorOf(rig);
  const order: string[] = start === undefined ? [] : [start];
  for (let count = 0; count < 40; count += 1) {
    turn(rig, 1);
    const next = cursorOf(rig);
    if (next === undefined || next === start) {
      break;
    }
    order.push(next);
  }
  return order;
}

/** The factory profile of the tests that need no change. */
export const FACTORY = monitorD3FactoryProfile;

/** Turns the knob clockwise until the open panel has the focus on a control; a missing control fails the test. */
export function focusPanelItem(rig: MachineRig, id: string): void {
  for (let count = 0; count < 30; count += 1) {
    if (panelFocus(rig) === id) {
      return;
    }
    turn(rig, 1);
  }
  throw new Error(`The control ${id} did not get the focus; it is on ${panelFocus(rig) ?? "none"}`);
}

/** Moves the focus of the open panel to a control and presses it. */
export function pressPanelItem(rig: MachineRig, id: string): void {
  focusPanelItem(rig, id);
  press(rig);
}

/** Opens the main menu with the Menu key. */
export function openMainMenu(rig: MachineRig): void {
  tap(rig, "menu");
}

/** The number of key tones so far. */
export function toneCount(rig: MachineRig): number {
  return tones(rig).length;
}
