import type { PatientRhythm } from "@openresus/protocol";
import { createBeatSchedule } from "@openresus/waveforms";
import type { IntrinsicBeatsBetween } from "@openresus/waveforms";

/**
 * The beats of the intrinsic rhythm of a snapshot, as the sensing function reads them (L15-ECG-007): the beat events of the waveform engine that have a QRS complex.
 *
 * @param rhythm - The rhythm of a patient snapshot.
 * @returns The beats of a period; a rhythm that cannot be scheduled has none (the waveform engine reports it where it draws).
 */
export function intrinsicBeatsOf(rhythm: PatientRhythm): IntrinsicBeatsBetween {
  try {
    const schedule = createBeatSchedule(rhythm);
    return (fromMs, toMs) =>
      schedule
        .beatsBetween(fromMs, toMs)
        .filter((beat) => beat.qrsMs > 0)
        .map((beat) => ({ atMs: beat.at, qrsMs: beat.qrsMs }));
  } catch {
    // A rhythm that cannot be scheduled has no beats; the waveform engine reports it where it draws.
    return () => [];
  }
}
