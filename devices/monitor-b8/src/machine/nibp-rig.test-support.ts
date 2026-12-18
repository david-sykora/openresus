import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { nibpSignalsOf } from "../nibp/nibp-signals.js";
import { audioPauseKeyYellowOf } from "./alarm-selectors.js";
import { createRig, withStartMode } from "./machine-rig.test-support.js";
import { menuKeysOf } from "./menu-bar.js";
import { nibpViewOf } from "./selectors.js";

import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { NibpSettings } from "../nibp/nibp-constants.js";
import type { NibpWindowView } from "../nibp/nibp-view.js";
import type { MachineEffect } from "./effects.js";
import type { MachineRig } from "./machine-rig.test-support.js";

/** The centre of the `NIBP Start` and `NIBP Auto Start` keys of the menu bar in screen px (B8-SCR-058, B8-SCR-059). */
export const NIBP_START_KEY = { x: 914, y: 988 } as const;
export const NIBP_AUTO_KEY = { x: 1020, y: 988 } as const;

/** The patient of the example of B8-NBP-026: 126/81 mmHg at 60 per minute, the cuff on, no server mean. */
export function examplePatient(overrides: PatientOverrides = {}): PatientSnapshot {
  return monitoredPatient({
    ...overrides,
    vitals: { hr: 60, systolic: 126, diastolic: 81, mean: null, ...overrides.vitals },
    attachments: { nibpCuff: true, ...overrides.attachments },
  });
}

/** What a test chooses about the monitor it starts. */
export interface NibpRigOptions {
  /** The patient the server gave to the device; the example patient by default. */
  readonly patient?: PatientSnapshot;
  /** Changes of the NIBP settings of the profile. */
  readonly nibp?: Partial<NibpSettings>;
  /** The clock time before the switch-on, for the clock grid. */
  readonly startMs?: number;
}

const rigs: MachineRig[] = [];

/** Stops every rig of the test; call from `afterEach`. */
export function stopNibpRigs(): void {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
}

/** The profile with the instant start and changes of the NIBP settings. */
export function nibpProfile(nibp: Partial<NibpSettings> = {}): MonitorB8SetupProfile {
  return withStartMode("instant", {
    ...monitorB8FactoryProfile,
    nibp: { ...monitorB8FactoryProfile.nibp, ...nibp },
  });
}

/**
 * A device on the normal screen with the instant start and a patient with a cuff.
 *
 * @param options - The patient, the NIBP settings and the clock time of the switch-on.
 * @returns The rig, with the effects of the start-up taken.
 */
export function startNibpRig(options: NibpRigOptions = {}): MachineRig {
  const rig = createRig({ setup: nibpProfile(options.nibp) });
  rigs.push(rig);
  rig.send({ type: "patient.updated", snapshot: options.patient ?? examplePatient() });
  rig.advance(options.startMs ?? 0);
  rig.send({ type: "press.power" });
  rig.take();
  return rig;
}

/** A point of the screen in logical px. */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/** Touches a point of the screen: a press and a release there. */
export function touchAt(rig: MachineRig, place: ScreenPoint): void {
  rig.send({ type: "touch.press", x: place.x, y: place.y });
  rig.send({ type: "touch.release", x: place.x, y: place.y });
}

/** What the NIBP window shows now. */
export function nibpNow(rig: MachineRig): NibpWindowView {
  return nibpViewOf(rig.snapshot().context, rig.clock.now());
}

/** The two NIBP keys of the menu bar as the screen draws them: the label keys and the fills. */
export function nibpKeys(rig: MachineRig): readonly (readonly [string | undefined, string])[] {
  const { nibp } = rig.snapshot().context;
  return menuKeysOf(nibpSignalsOf(nibp), {
    audioPauseKeyYellow: audioPauseKeyYellowOf(rig.snapshot()),
  })
    .filter((key) => key.id === "nibpStart" || key.id === "nibpAuto")
    .map((key) => [key.labelKey, key.fill]);
}

/** The device actions among the effects, as `type` text and payload. */
export function actionsOf(effects: readonly MachineEffect[]): readonly object[] {
  return effects.flatMap((effect) => (effect.type === "sendAction" ? [effect.action] : []));
}

/** The effects without the touch tone that every touch with an effect plays (B8-SND-015). */
export function withoutTouchTone(effects: readonly MachineEffect[]): readonly MachineEffect[] {
  return effects.filter((effect) => effect.type !== "playTone" || effect.id !== "tone-touch");
}
