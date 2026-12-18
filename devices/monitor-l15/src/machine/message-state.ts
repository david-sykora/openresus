import type { MessageKey, MessageParams } from "../messages/index.js";
import type { MessagesState } from "./context.js";

/** What it takes to add a message (MS01, MS02). */
export interface MessageAddition {
  readonly key: MessageKey;
  readonly params: MessageParams | undefined;
  /** Lifetime in milliseconds of a timed message; `undefined` for a message shown while its condition holds. */
  readonly durationMs: number | undefined;
}

/**
 * Adds a message, or renews it when it is already active: the parameters are
 * replaced and the message becomes the newest (MS01, MS02, OQ-190).
 *
 * @param messages - The messages now.
 * @param addition - The message to add.
 * @param nowMs - Clock time in milliseconds.
 * @returns The messages after the add.
 */
export function addMessage(
  messages: MessagesState,
  addition: MessageAddition,
  nowMs: number,
): MessagesState {
  const counter = messages.counter + 1;
  const entry = {
    key: addition.key,
    params: addition.params ?? {},
    expiresAtMs: addition.durationMs === undefined ? undefined : nowMs + addition.durationMs,
    seq: counter,
  };
  const others = messages.active.filter((message) => message.key !== addition.key);
  return { active: [...others, entry], counter };
}

/**
 * Removes a message (MS03, MS04).
 *
 * @param messages - The messages now.
 * @param key - The message to remove.
 * @returns The messages without it; unchanged when it is not active.
 */
export function removeMessage(messages: MessagesState, key: MessageKey): MessagesState {
  if (!messages.active.some((message) => message.key === key)) {
    return messages;
  }
  return { ...messages, active: messages.active.filter((message) => message.key !== key) };
}

/**
 * The ID of the delayed event that ends a timed message.
 *
 * @param key - The message.
 * @returns The ID used to schedule and cancel the timer.
 */
export function messageTimerId(key: MessageKey): string {
  return `msg:${key}`;
}

/**
 * Replaces the parameters of an active message and keeps its place in the order
 * (the counter of the no-breath alarm runs without moving the message).
 *
 * @param messages - The messages now.
 * @param key - The message.
 * @param params - The new parameters.
 * @returns The messages with the new parameters; unchanged when the message is not active.
 */
export function updateMessageParams(
  messages: MessagesState,
  key: MessageKey,
  params: MessageParams,
): MessagesState {
  if (!messages.active.some((message) => message.key === key)) {
    return messages;
  }
  return {
    ...messages,
    active: messages.active.map((message) =>
      message.key === key ? { ...message, params } : message,
    ),
  };
}
