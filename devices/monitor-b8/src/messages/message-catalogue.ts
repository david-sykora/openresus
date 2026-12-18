import { ECG_MESSAGES, NIBP_MESSAGES, SPO2_MESSAGES } from "./catalogue-monitoring.js";
import {
  CO2_MESSAGES,
  POWER_MESSAGES,
  TEMPERATURE_MESSAGES,
  TWELVE_LEAD_MESSAGES,
} from "./catalogue-other.js";

import type { MessageSpec } from "./message-spec.js";

/**
 * Every row of the message catalogue of 12-messages-and-sounds, in the order of its tables
 * (B8-MSG-009, B8-MSG-013). The row `nibpLimits` is six keys, one per limit text, whose texts are
 * the group `device.monitorB8.msg.nibpLimits`.
 */
export const MESSAGE_CATALOGUE = [
  ...ECG_MESSAGES,
  ...SPO2_MESSAGES,
  ...NIBP_MESSAGES,
  ...CO2_MESSAGES,
  ...TEMPERATURE_MESSAGES,
  ...TWELVE_LEAD_MESSAGES,
  ...POWER_MESSAGES,
] as const;

/** The key of a message of the catalogue. */
export type MessageKey = (typeof MESSAGE_CATALOGUE)[number]["key"];

const SPECS: ReadonlyMap<string, MessageSpec<MessageKey>> = new Map(
  MESSAGE_CATALOGUE.map((spec): [string, MessageSpec<MessageKey>] => [spec.key, spec]),
);

/**
 * The row of a message in the catalogue.
 *
 * @param key - The key of the message.
 * @returns Its row, or `undefined` for a key that is not in the catalogue.
 */
export function specOf(key: string): MessageSpec<MessageKey> | undefined {
  return SPECS.get(key);
}
