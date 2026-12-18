import type { MonitorB8SetupProfile } from "@openresus/protocol";

import type { AlarmToneSignals } from "../alarm/alarm-signals.js";
import type { AlarmPriority } from "../messages/message-model.js";

/**
 * What the alarm system asks of the sound engine (B8-SND-004 to B8-SND-009). `alarmToneSignalsOf`
 * computes it from the alarm state; the engine does the device part: which tone, start, stop, restart at the
 * pass start, one pass of the low tone, the 25 s repeat and the gain.
 */
export interface AlarmToneRequest {
  /** The highest priority among the alarms that 05 marks as audible; `undefined` without one (B8-SND-004). */
  readonly highest: AlarmPriority | undefined;
  /** An audio pause is running: no alarm tone sounds (B8-SND-008). */
  readonly paused: boolean;
  /**
   * How many low-priority alarms became active so far. Every increase is one onset; the engine
   * plays one pass of `tone-alarm-low` for it when nothing higher is audible (B8-SND-006).
   */
  readonly lowOnsets: number;
  /** `alarms.lowToneRepeat` of the settings in force (B8-SND-006). */
  readonly lowToneRepeat: "once" | "every25s";
  /**
   * How many reminder triggers there were so far. Every increase is one pass of
   * `tone-alarm-reminder` (B8-SND-009).
   */
  readonly reminderTriggers: number;
  /** `alarms.volumeHighMedium`, 1 to 10, for `tone-alarm-high` and `tone-alarm-medium` (B8-SND-020). */
  readonly volumeHighMedium: number;
  /** `alarms.volumeLow`, 1 to 10, for `tone-alarm-low` (B8-SND-020). */
  readonly volumeLow: number;
  /** `sounds.reminderVolume`, 1 to 10, for `tone-alarm-reminder` (B8-SND-020, B8-SET-303). */
  readonly reminderVolume: number;
}

/**
 * The request of the alarm system for the settings in force: its signals with the volumes and the
 * low-tone repeat of the profile (B8-SND-020).
 *
 * @param signals - The alarm signals.
 * @param settings - The settings in force.
 * @returns The request.
 */
export function alarmToneRequestOf(
  signals: AlarmToneSignals,
  settings: MonitorB8SetupProfile,
): AlarmToneRequest {
  return {
    highest: signals.highestAudible,
    paused: signals.audioPaused,
    lowOnsets: signals.lowOnsets,
    lowToneRepeat: settings.alarms.lowToneRepeat,
    reminderTriggers: signals.reminderTriggers,
    volumeHighMedium: settings.alarms.volumeHighMedium,
    volumeLow: settings.alarms.volumeLow,
    reminderVolume: settings.sounds.reminderVolume,
  };
}
