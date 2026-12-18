import { factoryProfile } from "../setup-profile.js";

import type { MonitoringView } from "../machine/index.js";
import type { SetupProfile } from "../setup-profile.js";

/** A monitoring view of a patient that is monitored normally: ECG sensed, HR 80, SpO2 measured. */
export const STEADY_MONITORING: MonitoringView = {
  hrSource: "ecg",
  hrBpm: 80,
  lastQrsAtMs: undefined,
  ecgDisconnected: false,
  timeline: [{ fromMs: 0, source: "II", sizeIndex: 2 }],
  sizeIndex: 2,
  spo2Phase: "measuring",
  spo2View: "spo2",
  advisory: "none",
  advisorySilenced: false,
  pulseLostAtMs: undefined,
  averagingS: 8,
  co2Phase: "monitoring",
  co2Scale: "autoscale",
  breaths: [],
};

/**
 * A monitoring view with some fields changed.
 *
 * @param overrides - The fields to change from {@link STEADY_MONITORING}.
 * @returns The view.
 */
export function monitoringWith(overrides: Partial<MonitoringView> = {}): MonitoringView {
  return { ...STEADY_MONITORING, ...overrides };
}

/**
 * The factory profile with other waveforms in channels 2 and 3.
 *
 * @param channel2 - What channel 2 shows.
 * @param channel3 - What channel 3 shows.
 * @returns The profile.
 */
export function profileWithChannels(
  channel2: SetupProfile["monitoring"]["channel2"],
  channel3: SetupProfile["monitoring"]["channel3"],
): SetupProfile {
  return { ...factoryProfile, monitoring: { ...factoryProfile.monitoring, channel2, channel3 } };
}
