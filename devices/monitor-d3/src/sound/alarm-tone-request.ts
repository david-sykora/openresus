import { reminderTriggersAt } from "../alarm/alarm-reminder.js";
import { alarmDriveOf } from "../machine/alarm-drive.js";

import type { AudiblePriority } from "../machine/alarm-drive.js";
import type { MachineSnapshot } from "../machine/selectors.js";
import type { VolumeLevel } from "./gain.js";

/** The alarm tone intervals of the profile in force, in seconds (D3-SND-011). */
export interface ToneIntervals {
  /** `alarms.toneIntervalHighS`, 3 to 15. */
  readonly highS: number;
  /** `alarms.toneIntervalMediumS`, 3 to 30. */
  readonly mediumS: number;
  /** `alarms.toneIntervalLowS`, 16 to 30. */
  readonly lowS: number;
}

/**
 * What the alarm system asks of the sound engine (D3-SND-009 to D3-SND-013). {@link alarmToneRequestOf}
 * computes it from the alarm state; the engine does the device part: which tone, start, stop,
 * restart at the pass start, the interval-adjusted final silence and the gain.
 */
export interface AlarmToneRequest {
  /** The highest priority among the alarms that 05 marks as audible; `none` without one (D3-SND-009). */
  readonly audible: AudiblePriority;
  /** A special technical alarm decides the tone: gain 1.0, regardless of the volume (D3-SND-012). */
  readonly special: boolean;
  /** Alarms are paused or off: no alarm tone sounds, except for a special alarm (D3-SND-012). */
  readonly paused: boolean;
  /** How many reminders are due since the alarm state began; every increase is one pass of `tone-alarm-reminder` (D3-SND-013, D3-ALM-127). */
  readonly reminderTriggers: number;
  /** The alarm volume, 1 to 10 (`alarms.volume`, D3-SND-019). */
  readonly volume: number;
  /** The reminder volume (`alarms.reminderVolume`, D3-SND-019). */
  readonly reminderVolume: VolumeLevel;
  /** The three tone intervals of the profile in force. */
  readonly intervals: ToneIntervals;
}

/** The reminder volume of the settings as a three-step level (`medium` is `Med`). */
const REMINDER_LEVEL: Readonly<Record<"high" | "medium" | "low", VolumeLevel>> = {
  high: "high",
  medium: "med",
  low: "low",
};

/**
 * The request of the alarm system at a time (D3-SND-009 to D3-SND-013, D3-ALM-120 to D3-ALM-129):
 * the drive points with the session volume, the reminder volume and the tone intervals of the
 * alarm settings in force. Nothing sounds before the lamp test ends, in `off`, `noPower`, `starting`
 * and `shuttingDown` (D3-ALM-009).
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The session clock: the reminder count is a function of it.
 * @returns The request.
 */
export function alarmToneRequestOf(snapshot: MachineSnapshot, nowMs: number): AlarmToneRequest {
  const drive = alarmDriveOf(snapshot, nowMs);
  const alarms = snapshot.context.traineeSettings.alarms;
  return {
    audible: drive.audible,
    special: drive.special,
    paused: drive.pauseBacklight,
    reminderTriggers: reminderTriggersAt(
      snapshot.context.alarmSignals.state,
      alarms.reminderTone,
      nowMs,
    ),
    volume: alarms.volume,
    reminderVolume: REMINDER_LEVEL[alarms.reminderVolume],
    intervals: {
      highS: alarms.toneIntervalHighS,
      mediumS: alarms.toneIntervalMediumS,
      lowS: alarms.toneIntervalLowS,
    },
  };
}
