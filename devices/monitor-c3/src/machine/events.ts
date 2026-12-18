import type { DecisionOverride } from "@openresus/device-sdk/shock-advisory";
import type { MonitorC3SetupProfile, NibpFailureKind, SetupProfileId } from "@openresus/protocol";

import type { BatteryLevel, SlotNumber } from "../power/battery-model.js";
import type { PressType, ReleaseType } from "./keys.js";
import type { PatientEvent } from "./patient-events.js";

/** A control goes down (C3-CTL-053): one event per control and key-down. */
export interface PressEvent {
  readonly type: PressType;
}

/** A control goes up (C3-CTL-053, C3-CTL-054). */
export interface ReleaseEvent {
  readonly type: ReleaseType;
}

/** One detent of the jog dial; clockwise is `+1` (C3-CTL-039). */
export interface DialRotateEvent {
  readonly type: "dial.rotate";
  readonly delta: 1 | -1;
}

/** The jog dial is pressed. */
export interface DialPressEvent {
  readonly type: "dial.press";
}

/** The instructor sets what a battery slot holds (C3-PWR-064). */
export interface ServerSetBatteryEvent {
  readonly type: "server.setBattery";
  readonly slot: SlotNumber;
  readonly levelPercent: BatteryLevel;
}

/** The instructor connects or disconnects external power (C3-PWR-064). */
export interface ServerSetMainsEvent {
  readonly type: "server.setMains";
  readonly on: boolean;
}

/** The instructor chooses or changes the setup profile (C3-SET-001, C3-SET-002). */
export interface SetupChangedEvent {
  readonly type: "setup.changed";
  readonly profileId: SetupProfileId;
  readonly profile: MonitorC3SetupProfile;
}

/** The instructor arms a failure for the next completed NIBP measurement, or clears it (NB28, C3-NBP-022). */
export interface ServerNibpFailNextEvent {
  readonly type: "server.nibpFailNext";
  readonly kind: NibpFailureKind | null;
}

/** The instructor fails a running NIBP measurement at once (NB10, C3-NBP-022). */
export interface ServerNibpFailNowEvent {
  readonly type: "server.nibpFailNow";
  readonly kind: NibpFailureKind;
}

/** The instructor forces the result of the next shock advisory analysis, or clears the override (C3-AED-085, AE53). */
export interface ServerForceDecisionEvent {
  readonly type: "server.forceDecision";
  readonly decision: DecisionOverride;
}

/** The inputs of the front panel and the commands of the server. */
export type InputEvent =
  | PressEvent
  | ReleaseEvent
  | DialRotateEvent
  | DialPressEvent
  | ServerSetBatteryEvent
  | ServerSetMainsEvent
  | ServerNibpFailNextEvent
  | ServerNibpFailNowEvent
  | ServerForceDecisionEvent
  | SetupChangedEvent
  | PatientEvent;
