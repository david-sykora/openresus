import { MAX_PACING_CURRENT_MA } from "./attachments.js";
import { MAX_PACING_RATE_PPM, MIN_PACING_RATE_PPM } from "./device-action.js";
import { MONITOR_C3_MAX_PACING_CURRENT_MA } from "./devices/monitor-c3/device-status.js";
import { C3_ENERGIES_J } from "./devices/monitor-c3/setup-values.js";
import {
  D3_ENERGIES_J,
  MONITOR_D3_MAX_PACING_CURRENT_MA,
  MONITOR_D3_MAX_PACING_RATE_PPM,
  MONITOR_D3_MIN_PACING_RATE_PPM,
} from "./devices/monitor-d3/setup-values.js";
import {
  G1_ENERGIES_J,
  MONITOR_G1_MAX_PACING_CURRENT_MA,
  MONITOR_G1_MAX_PACING_RATE_PPM,
  MONITOR_G1_MIN_PACING_RATE_PPM,
} from "./devices/monitor-g1/setup-values.js";
import {
  MONITOR_L15_MAX_PACING_RATE_PPM,
  MONITOR_L15_MIN_PACING_RATE_PPM,
  SELECTABLE_ENERGIES_J,
} from "./devices/monitor-l15/setup-values.js";

import type { DeviceId } from "./identifiers.js";

/** An inclusive range of whole numbers. */
export interface NumberRange {
  /** Lowest value. */
  readonly min: number;
  /** Highest value. */
  readonly max: number;
}

/**
 * What the device actions of one model may carry (CP-06). The action schemas accept the union of
 * the models; the server checks an action against the limits of the sending model. A range is
 * `null` for a model that sends no action the range limits (ADR 0023 decision 2): the server's
 * checks skip it.
 */
export interface DeviceActionLimits {
  /** Set pacing rate in pulses per minute (`pacingChanged.rateBpm`); `null` for a model without pacing. */
  readonly pacingRateBpm: NumberRange | null;
  /** Set pacing current in milliamperes (`pacingChanged.currentMa`); `null` for a model without pacing. */
  readonly pacingCurrentMa: NumberRange | null;
  /** The energies in joules a shock can have (`defibrillate.energyJ`); `null` for a model without a shock. */
  readonly shockEnergiesJ: readonly number[] | null;
}

/**
 * The action limits of every device model. Adding a device id without an entry here does not
 * compile.
 */
export const DEVICE_ACTION_LIMITS: Readonly<Record<DeviceId, DeviceActionLimits>> = {
  "monitor-l15": {
    pacingRateBpm: { min: MONITOR_L15_MIN_PACING_RATE_PPM, max: MONITOR_L15_MAX_PACING_RATE_PPM },
    pacingCurrentMa: { min: 0, max: MAX_PACING_CURRENT_MA },
    shockEnergiesJ: SELECTABLE_ENERGIES_J,
  },
  "monitor-c3": {
    pacingRateBpm: { min: MIN_PACING_RATE_PPM, max: MAX_PACING_RATE_PPM },
    pacingCurrentMa: { min: 0, max: MONITOR_C3_MAX_PACING_CURRENT_MA },
    shockEnergiesJ: C3_ENERGIES_J,
  },
  "monitor-b8": { pacingRateBpm: null, pacingCurrentMa: null, shockEnergiesJ: null },
  "monitor-d3": {
    pacingRateBpm: { min: MONITOR_D3_MIN_PACING_RATE_PPM, max: MONITOR_D3_MAX_PACING_RATE_PPM },
    pacingCurrentMa: { min: 0, max: MONITOR_D3_MAX_PACING_CURRENT_MA },
    shockEnergiesJ: D3_ENERGIES_J,
  },
  "monitor-g1": {
    pacingRateBpm: { min: MONITOR_G1_MIN_PACING_RATE_PPM, max: MONITOR_G1_MAX_PACING_RATE_PPM },
    pacingCurrentMa: { min: 0, max: MONITOR_G1_MAX_PACING_CURRENT_MA },
    shockEnergiesJ: G1_ENERGIES_J,
  },
};

// A map, so that a device id coming from outside is never used as a property name.
const LIMITS_BY_DEVICE: ReadonlyMap<string, DeviceActionLimits> = new Map(
  Object.entries(DEVICE_ACTION_LIMITS),
);

/**
 * The action limits of a device model.
 *
 * @param deviceId - The device model.
 * @returns The limits, or `undefined` for an unknown model.
 */
export function deviceActionLimitsOf(deviceId: string): DeviceActionLimits | undefined {
  return LIMITS_BY_DEVICE.get(deviceId);
}
