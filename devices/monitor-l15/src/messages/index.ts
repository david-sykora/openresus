/**
 * The message catalogue data and the selection of the two message rows of
 * MonitorL15 (12-messages-and-sounds).
 *
 * @packageDocumentation
 */
export { MESSAGE_CATALOGUE, messageSpec } from "./catalogue.js";
export type { MessageClass, MessageKey, MessageRow, MessageSpec } from "./catalogue.js";
export { formatCounter } from "./format-counter.js";
export { selectMessages } from "./select-messages.js";
export type {
  ActiveMessage,
  MessageParams,
  MessageParamValue,
  MessageSelection,
  MessageSelectionState,
} from "./select-messages.js";
