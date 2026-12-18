import { lampAt } from "../alarm/alarm-lamp.js";
import { alarmPresentationOf } from "./alarm-view.js";

import type { LampColour } from "../alarm/alarm-lamp.js";
import type { MachineSnapshot } from "./selectors.js";

export type { LampColour } from "../alarm/alarm-lamp.js";

/** The highest priority that sounds: none, or the priority of the alarm that decides the tone (D3-ALM-008). */
export type AudiblePriority = "none" | "high" | "medium" | "low";

/** The alarm lamp: its colour now and whether it flashes (D3-ALM-110, D3-ALM-111). */
export interface LampDrive {
  readonly colour: LampColour;
  readonly flashing: boolean;
}

/**
 * What the rest of the device reads from the alarm system (D3-ALM-110, D3-ALM-113, D3-ALM-120): the
 * lamp, the Alarm Pause backlight, the highest audible priority and the special flag of the alarm
 * tone.
 */
export interface AlarmDrivePoints {
  readonly lamp: LampDrive;
  /** The Alarm Pause key is lit red: alarms are paused or off (D3-CTL-074, D3-ALM-113). */
  readonly pauseBacklight: boolean;
  readonly audible: AudiblePriority;
  /** A special technical alarm decides the tone (D3-ALM-126). */
  readonly special: boolean;
}

/** No alarm: the lamp unlit, the key unlit, nothing sounds. */
export const NO_ALARM: AlarmDrivePoints = {
  lamp: { colour: "none", flashing: false },
  pauseBacklight: false,
  audible: "none",
  special: false,
};

/**
 * The alarm drive points of the machine state at a time: the lamp by the level it took and the time
 * it took it, the key backlight by the alarm state, and the tone choice by the presentation of the
 * alarms. Nothing is driven before the lamp test ends and after the switch-off (D3-ALM-009,
 * D3-PWR-064).
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The session clock; the clock of the machine by default.
 * @returns The drive points; `NO_ALARM` itself while nothing is driven.
 */
export function alarmDriveOf(
  snapshot: MachineSnapshot,
  nowMs: number = snapshot.context.clock.now(),
): AlarmDrivePoints {
  const presentation = alarmPresentationOf(snapshot, nowMs);
  const audible = presentation.highestAudible ?? "none";
  const lamp = lampAt(snapshot.context.alarmSignals.lamp, nowMs);
  const pauseBacklight = presentation.state === "paused" || presentation.state === "off";
  const special = presentation.alarms.some(
    (alarm) => alarm.audible && alarm.kind === "special" && alarm.priority === audible,
  );
  return lamp.colour === "none" && !lamp.flashing && !pauseBacklight && audible === "none"
    ? NO_ALARM
    : { lamp, pauseBacklight, audible, special };
}
