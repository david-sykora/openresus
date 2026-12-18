import { messageSpec } from "./catalogue.js";

import type { MessageClass, MessageKey } from "./catalogue.js";

/** The value of one placeholder of a message text. */
export type MessageParamValue = string | number;

/** The values of the placeholders of a message text, by placeholder name (`battery`, `energy`, ...). */
export type MessageParams = Readonly<Record<string, MessageParamValue>>;

/** A message that is currently active (L15-MSG-002). */
export interface ActiveMessage {
  /** Key of the message in the catalogue. */
  readonly key: MessageKey;
  /** Values of the placeholders of the text. */
  readonly params: MessageParams;
  /** Clock time in milliseconds when a timed message expires; `undefined` for a message shown while its condition holds. */
  readonly expiresAtMs: number | undefined;
  /** Counter that grows with every add; a higher number is newer (L15-MSG-003). */
  readonly seq: number;
}

/** The part of the machine state the selection reads: the set of active messages. */
export interface MessageSelectionState {
  readonly active: readonly ActiveMessage[];
}

/** The two message rows and the messages that belong to a panel. */
export interface MessageSelection {
  /** Message row 1 (upper), if any. */
  readonly upper: ActiveMessage | undefined;
  /** Message row 2 (lower), if any; a single message is always here. */
  readonly lower: ActiveMessage | undefined;
  /** Active messages drawn inside their panel or dialog, oldest first (L15-MSG-007). */
  readonly panel: readonly ActiveMessage[];
}

/** Precedence rank of a class: the lower the rank the more urgent (L15-MSG-001). */
function classRank(messageClass: MessageClass): number {
  switch (messageClass) {
    case "prompt":
      return 0;
    case "alarm":
      return 1;
    case "status":
      return 2;
    case "info":
      return 3;
  }
}

function isPanelMessage(message: ActiveMessage): boolean {
  return messageSpec(message.key).row === "panel";
}

function isLowerRowMessage(message: ActiveMessage): boolean {
  return messageSpec(message.key).row === "lower";
}

/** Most urgent first: by class, then newest first within a class (L15-MSG-003, OQ-110). */
function compareUrgency(first: ActiveMessage, second: ActiveMessage): number {
  const byClass =
    classRank(messageSpec(first.key).class) - classRank(messageSpec(second.key).class);
  return byClass === 0 ? second.seq - first.seq : byClass;
}

/**
 * Chooses the two rows of the message area (L15-SCR-020) from the active
 * messages; a pure function of the machine state (L15-MSG-005).
 *
 * Messages of a panel are drawn inside it and take no row. The others are
 * sorted by class (`prompt`, `alarm`, `status`, `info`) and newest first. One
 * message alone is in the lower row. Of two, the more urgent one is in the
 * lower row, except that when exactly one of them belongs to the `lower` row
 * of the catalogue that one is in the lower row. With more than two, only the
 * two most urgent are shown (OQ-110).
 *
 * @param state - The set of active messages.
 * @returns The upper row, the lower row and the panel messages.
 */
export function selectMessages(state: MessageSelectionState): MessageSelection {
  const panel = state.active.filter(isPanelMessage).toSorted((a, b) => a.seq - b.seq);
  const [first, second] = state.active
    .filter((message) => !isPanelMessage(message))
    .toSorted(compareUrgency);
  if (first === undefined) {
    return { upper: undefined, lower: undefined, panel };
  }
  if (second === undefined) {
    return { upper: undefined, lower: first, panel };
  }
  const secondIsLower = isLowerRowMessage(second) && !isLowerRowMessage(first);
  return secondIsLower
    ? { upper: first, lower: second, panel }
    : { upper: second, lower: first, panel };
}
