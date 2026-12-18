import type { MessageKey } from "../messages/message-catalogue.js";

/**
 * The id of the delayed event that ends a timed message (B8-MSG-005); a new trigger cancels the
 * schedule with this id and makes a new one, so the timer restarts (B8-OPT-004).
 *
 * @param key - The message.
 * @returns The id.
 */
export function messageTimerId(key: MessageKey): string {
  return `msg.${key}`;
}
