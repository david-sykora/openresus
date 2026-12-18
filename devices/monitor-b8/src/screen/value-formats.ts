import { RATE_RANGE_PER_MIN } from "../monitoring/heart-rate.js";

import type { ValueFormat } from "./value-format.js";

/**
 * The resolution and the display range of every measured value (B8-SCR-117). The windows write the
 * values with them, and the alarm system compares the limits with the values that are displayed
 * (B8-ALM-003).
 */

/** Whole numbers 0 to 300 /min (B8-ECG-021, B8-SPO-002). */
export const RATE_FORMAT: ValueFormat = { decimals: 0, ...RATE_RANGE_PER_MIN };

/** SpO2 0 to 100 % (B8-SPO-001). */
export const SPO2_FORMAT: ValueFormat = { decimals: 0, min: 0, max: 100 };

/** Values without a display range in 04: whole numbers (EtCO2, FiCO2, RR; OQ-1439). */
export const OPEN_FORMAT: ValueFormat = {
  decimals: 0,
  min: Number.NEGATIVE_INFINITY,
  max: Number.POSITIVE_INFINITY,
};

/** The temperature with its decimal and no display range in 04 (B8-TMP-001, OQ-1439). */
export const TEMPERATURE_FORMAT: ValueFormat = { ...OPEN_FORMAT, decimals: 1 };
