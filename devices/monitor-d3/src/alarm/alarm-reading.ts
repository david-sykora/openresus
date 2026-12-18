import type { AlarmId, AlarmLevel } from "./alarm-catalogue.js";

/**
 * One alarm as the device reads it at one moment: its condition, whether the mode and the row
 * allow it at all, its level and its onset delay (D3-ALM-011). The SDK evaluator turns the readings
 * into instances.
 */
export interface AlarmReading {
  readonly id: AlarmId;
  readonly condition: boolean;
  /** `false` removes the alarm in any state: a row `Off`, a mode rule, a parameter the mode does not display (D3-ALM-006, D3-ALM-215). */
  readonly enabled: boolean;
  readonly level: AlarmLevel;
  readonly onsetDelayMs: number;
}
