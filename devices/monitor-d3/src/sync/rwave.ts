/**
 * The R wave of 08 (D3-SYN-008, D3-SYN-010): a QRS complex that the QRS detection of 04 reports
 * (`patient.qrs`, `devices/monitor-d3/src/monitoring/qrs-detector.ts`) on the source of `wave1`
 * while that source is valid. The detection reports none in asystole and VF, where the rhythm has
 * no QRS complex.
 */

/**
 * The clock time of the peak of an R wave: the middle of the complex, the onset plus half of its
 * duration rounded, as MonitorL15 places its sense marker.
 *
 * @param onsetMs - The clock time of the onset of the QRS complex.
 * @param qrsMs - The duration of the complex in ms.
 * @returns The clock time of the peak.
 */
export function rwavePeakMs(onsetMs: number, qrsMs: number): number {
  return onsetMs + Math.round(qrsMs / 2);
}

/**
 * Whether a QRS complex counts as an R wave: the channels run (the main screen shows) and the
 * ECG1 source, which is the lead shown in `wave1` (`Pads` or a cable lead), is valid
 * (D3-SYN-009, D3-SYN-010). A change of the lead changes the source at once: the validity is the
 * one of the new choice.
 *
 * @param channelsRunning - The monitoring channels run.
 * @param sourceValid - The ECG1 source is valid (`Pads` with the pads on and the cable plugged in, or a cable lead with its electrodes on).
 * @returns `true` when the complex is an R wave.
 */
export function isRwave(channelsRunning: boolean, sourceValid: boolean): boolean {
  return channelsRunning && sourceValid;
}
