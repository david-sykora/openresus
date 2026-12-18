import type { ForwardedFamily } from "./analytics-sink.js";

/** The longest event name Umami accepts, in characters. */
export const MAX_EVENT_NAME_LENGTH = 50;

/** A training was created; sent after `POST /api/sessions` answered (AE-04). */
export const TRAINING_CREATED_EVENT = "training-created";

/** The instructor's control panel joined its training for the first time (AE-04). */
export const INSTRUCTOR_JOINED_EVENT = "instructor-joined";

/** A device page joined its training for the first time (AE-04). */
export const DEVICE_JOINED_EVENT = "device-joined";

/** A device page left its training on purpose, through the menu (AE-04). */
export const DEVICE_LEFT_EVENT = "device-left";

/** The names of the lifecycle events. They are not messages of the protocol and are never coalesced (AE-04, AE-06). */
export const LIFECYCLE_EVENT_NAMES: readonly string[] = [
  TRAINING_CREATED_EVENT,
  INSTRUCTOR_JOINED_EVENT,
  DEVICE_JOINED_EVENT,
  DEVICE_LEFT_EVENT,
];

/**
 * Whether a name is one of the lifecycle events.
 *
 * @param name - An event name.
 */
export function isLifecycleEvent(name: string): boolean {
  return LIFECYCLE_EVENT_NAMES.includes(name);
}

/**
 * The event name of a protocol message: `instructor:<type>`, `device:<type>` or
 * `device-event:<type>`.
 *
 * @param family - Which kind of message.
 * @param type - The `type` of the command, the action or the log entry.
 */
export function forwardedEventName(family: ForwardedFamily, type: string): string {
  return `${family}:${type}`;
}

/**
 * Whether Umami takes a name: not empty and at most {@link MAX_EVENT_NAME_LENGTH} characters.
 *
 * @param name - An event name.
 */
export function isUsableEventName(name: string): boolean {
  return name.length > 0 && name.length <= MAX_EVENT_NAME_LENGTH;
}
