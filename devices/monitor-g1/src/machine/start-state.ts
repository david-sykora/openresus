import { MONITOR_G1_DEFAULT_ENERGY_J } from "@openresus/protocol";

import type { EcgSource } from "./ecg-source.js";

/**
 * The start state of the device (G1-PWR-004, G1-SET-002): the same at every start of the device
 * page, nothing is kept from an earlier use (OQ-2520). No profile, command or setting changes it.
 */
export const START_STATE = {
  /** The ECG source of the lead buttons: `Pads` is pressed (G1-ECG-001). */
  ecgSource: "pads" satisfies EcgSource,
  /** SYNC is off (G1-SYN-002). */
  sync: false,
  /** The selected shock energy in joules (G1-DEF-001). */
  energyJ: MONITOR_G1_DEFAULT_ENERGY_J,
  /** The shocks delivered since the start. */
  shockCount: 0,
  /** The set pacing rate in pulses per minute (G1-PAC-002). */
  pacingRateBpm: 70,
  /** The set pacing current in milliamperes (G1-PAC-003). */
  pacingCurrentMa: 60,
} as const;
