import { monitorB8FactoryProfile } from "@openresus/protocol";
import type {
  EcgLeads,
  ElectrodeId,
  MonitorB8SetupProfile,
  PatientSnapshot,
} from "@openresus/protocol";

import { patientWith } from "../monitoring/patient.test-support.js";
import { keyBoxOfSlot } from "../screen/twelve-lead-layout.js";
import { createRig, withStartMode } from "./machine-rig.test-support.js";
import { twelveLeadViewOf } from "./selectors.js";

import type { TwelveLeadKeyId } from "../twelve-lead/twelve-lead-keys.js";
import type { TwelveLeadScreenView } from "../twelve-lead/twelve-lead-view.js";
import type { MachineRig } from "./machine-rig.test-support.js";

/** A point of the screen in logical px. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A cable and the electrodes that are off, as a test writes it. */
export interface Cable {
  readonly set: EcgLeads["set"];
  readonly off: readonly ElectrodeId[];
}

/** The patient with the given cable; the 10-wire cable with every electrode on by default. */
export function twelveLeadPatient(
  cable: Cable = { set: "twelveLead", off: [] },
  seq = 1,
): PatientSnapshot {
  return {
    ...patientWith({ attachments: { ecgLeads: { set: cable.set, off: [...cable.off] } } }),
    seq,
  };
}

/** The factory profile with the instant start and `twelveLead.patientDataRequired` as given. */
export function profileWithRequired(required: boolean): MonitorB8SetupProfile {
  return withStartMode("instant", {
    ...monitorB8FactoryProfile,
    twelveLead: { patientDataRequired: required },
  });
}

const rigs: MachineRig[] = [];

/** Stops every rig of the test; call from `afterEach`. */
export function stopTwelveLeadRigs(): void {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
}

/**
 * A device on the normal screen with the instant start at time 0, which the server has given a
 * patient with the 10-wire cable before the switch-on.
 *
 * @param leads - The cable of the patient.
 * @param setup - The profile; the factory profile with the instant start by default.
 * @returns The rig, stopped by {@link stopTwelveLeadRigs}.
 */
export function startTwelveLead(
  leads: Cable = { set: "twelveLead", off: [] },
  setup: MonitorB8SetupProfile = profileWithRequired(false),
): MachineRig {
  const rig = createRig({ setup });
  rigs.push(rig);
  rig.send({ type: "patient.updated", snapshot: twelveLeadPatient(leads) });
  rig.send({ type: "press.power" });
  rig.take();
  return rig;
}

/**
 * A device on the normal screen with the instant start at time 0 that the server has given no
 * patient yet.
 *
 * @param setup - The profile; the factory profile with the instant start by default.
 * @returns The rig, stopped by {@link stopTwelveLeadRigs}.
 */
export function startWithoutPatient(
  setup: MonitorB8SetupProfile = profileWithRequired(false),
): MachineRig {
  const rig = createRig({ setup });
  rigs.push(rig);
  rig.send({ type: "press.power" });
  rig.take();
  return rig;
}

/** A touch: the press and the release at a point. */
export function touch(rig: MachineRig, point: Point): void {
  rig.send({ type: "touch.press", x: point.x, y: point.y });
  rig.send({ type: "touch.release", x: point.x, y: point.y });
}

/** The open view; fails the test when none is open. */
export function viewOf(rig: MachineRig): TwelveLeadScreenView {
  const view = twelveLeadViewOf(rig.snapshot().context);
  if (view === undefined) {
    throw new Error("The 12-lead view is not open");
  }
  return view;
}

/** The middle of a key of the open view. */
export function keyPoint(rig: MachineRig, id: TwelveLeadKeyId): Point {
  const key = viewOf(rig).keys.find((entry) => entry.id === id);
  if (key === undefined) {
    throw new Error(`The view has no key ${id}`);
  }
  const box = keyBoxOfSlot(key.slot);
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

/** A touch on a key of the open view. */
export function pressKey(rig: MachineRig, id: TwelveLeadKeyId): void {
  touch(rig, keyPoint(rig, id));
}

/** The middle of the key `12 Lead,` `Analysis` of `Procedures`: left column, row 3 of a menu without tabs (B8-OPT-051). */
export const PROCEDURES_12_LEAD: Point = { x: 72 + 79, y: 471 + 29 };

/** The middle of the key `Procedures` of the menu bar (B8-SCR-049). */
export const PROCEDURES_KEY: Point = { x: 379, y: 988 };

/** The effects of a type among the effects the rig recorded. */
export function effectsOfType(rig: MachineRig, type: string): readonly unknown[] {
  return rig.effects.filter((effect) => effect.type === type);
}

/** Opens `Procedures` with its key and `12 Lead,` `Analysis` with a touch (B8-L12-003). */
export function openFromProcedures(rig: MachineRig): void {
  touch(rig, PROCEDURES_KEY);
  touch(rig, PROCEDURES_12_LEAD);
}
