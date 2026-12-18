import type { MonitorC3Mode } from "@openresus/protocol";

import type { KeyName } from "../machine/keys.js";
import type { SyncMode } from "../sync/sync-model.js";
import type { TherapyTimerName } from "./therapy-effects.js";

/** A mode was entered (`mode.enter*`). */
export interface TherapyModeEvent {
  readonly kind: "mode";
  readonly mode: MonitorC3Mode;
}

/** A key or softkey goes down (`press.*`). */
export interface TherapyKeyEvent {
  readonly kind: "key";
  readonly key: KeyName;
}

/** The Shock key goes up (`release.shock`). */
export interface TherapyShockReleaseEvent {
  readonly kind: "shockRelease";
}

/** The jog dial turns by one detent, `1` clockwise. */
export interface TherapyJogRotateEvent {
  readonly kind: "jogRotate";
  readonly delta: 1 | -1;
}

/** The jog dial is pressed. */
export interface TherapyJogPressEvent {
  readonly kind: "jogPress";
}

/** The pads or the cable changed (`patient.padsOn`, `padsOff`, `cableOn`, `cableOff`), or a QRS was detected on channel 1 (`patient.qrs`). */
export interface TherapyPatientEvent {
  readonly kind: "patient";
  readonly change: "padsOn" | "padsOff" | "cableOn" | "cableOff" | "qrs";
}

/** A timer of the region fired. */
export interface TherapyTimerEvent {
  readonly kind: "timer";
  readonly name: TherapyTimerName;
}

/** The CPR timer reached a whole multiple k of the CPR interval (`cpr.intervalReached`, CT04). */
export interface TherapyIntervalEvent {
  readonly kind: "interval";
  readonly k: number;
}

/** The sync menu applied another mode (`sync.changed`). */
export interface TherapySyncModeEvent {
  readonly kind: "syncMode";
  readonly mode: SyncMode;
}

/** The events of the user: a key, the Shock release, the jog dial. */
export type TherapyInputEvent =
  TherapyKeyEvent | TherapyShockReleaseEvent | TherapyJogRotateEvent | TherapyJogPressEvent;

/** What happened to the region `therapy` (13-statechart, region `therapy`). */
export type TherapyEvent =
  | TherapyModeEvent
  | TherapyKeyEvent
  | TherapyShockReleaseEvent
  | TherapyJogRotateEvent
  | TherapyJogPressEvent
  | TherapyPatientEvent
  | TherapySyncModeEvent
  | TherapyTimerEvent
  | TherapyIntervalEvent;
