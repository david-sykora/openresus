import type { TranslationKey } from "@openresus/i18n";

import { specOf } from "./message-catalogue.js";

import type { MessageKey } from "./message-catalogue.js";
import type { MessagePlace } from "./message-spec.js";

/** An active message of the model. */
export interface MessageEntry {
  readonly key: MessageKey;
  /** Grows with every add, so the order of the messages survives a replacement. */
  readonly seq: number;
  /** The time at which a timed message ends; `undefined` for a message whose owner removes it. */
  readonly expiresAt: number | undefined;
}

/** The active messages of the device (B8-MSG-001). */
export interface MessageState {
  readonly entries: readonly MessageEntry[];
  readonly counter: number;
}

/** The state of a device without a message (B8-MSG-011). */
export const EMPTY_MESSAGES: MessageState = { entries: [], counter: 0 };

/** The priority of an alarm; the alarm system ranks the alarms of the alarm area (05). */
export type AlarmPriority = "high" | "medium" | "low";

/** An alarm of the alarm area as the alarm system ranks it. */
export interface AlarmAreaEntry {
  readonly key: MessageKey;
  readonly priority: AlarmPriority;
}

/** The kind of a box of the alarm area (B8-MSG-003). */
export type BoxKind = AlarmPriority | "info";

/** One box of the alarm area. */
export interface AreaBox {
  readonly key: MessageKey;
  readonly kind: BoxKind;
  readonly textKey: TranslationKey;
}

/** The alarm area shows at most this many boxes (B8-MSG-002, B8-SCR-014). */
export const MAX_AREA_BOXES = 5;

/**
 * Adds a message, or replaces the active one with the same key and makes it the newest, so there
 * is never more than one box of a message (B8-OPT-004). A timed message ends after the duration of
 * its catalogue row; `durationMs` overrides it.
 *
 * @param state - The active messages.
 * @param key - The message.
 * @param nowMs - The time of the clock.
 * @param durationMs - The lifetime of a timed message in milliseconds, when it differs.
 * @returns The new state; the same state for a message that is not in the catalogue.
 */
export function addMessage(
  state: MessageState,
  key: MessageKey,
  nowMs: number,
  durationMs?: number,
): MessageState {
  const spec = specOf(key);
  if (spec === undefined) {
    return state;
  }
  const lifetime =
    durationMs ?? (spec.lifetime.type === "timed" ? spec.lifetime.durationMs : undefined);
  const counter = state.counter + 1;
  const entry: MessageEntry = {
    key,
    seq: counter,
    expiresAt: lifetime === undefined ? undefined : nowMs + lifetime,
  };
  return { counter, entries: [...state.entries.filter((item) => item.key !== key), entry] };
}

/**
 * Removes a message in the frame its condition ends.
 *
 * @param state - The active messages.
 * @param key - The message.
 * @returns The new state.
 */
export function removeMessage(state: MessageState, key: MessageKey): MessageState {
  return { ...state, entries: state.entries.filter((item) => item.key !== key) };
}

/**
 * The active messages of one place, newest first; a timed message that has run out is not
 * included (B8-MSG-010).
 *
 * @param state - The active messages.
 * @param place - The place.
 * @param nowMs - The time of the clock.
 * @returns The entries of the place.
 */
export function messagesOfPlace(
  state: MessageState,
  place: MessagePlace,
  nowMs: number,
): readonly MessageEntry[] {
  return state.entries
    .filter((entry) => entry.expiresAt === undefined || entry.expiresAt > nowMs)
    .filter((entry) => specOf(entry.key)?.places.includes(place) ?? false)
    .sort((left, right) => right.seq - left.seq);
}

/**
 * The boxes of the alarm area (B8-MSG-002, B8-MSG-003, B8-OPT-006): the alarm entries in the order
 * the alarm system ranks them, then the informational messages newest first, at most five. A sixth
 * box waits for a free place; a timed message keeps running while it is hidden.
 *
 * @param state - The active messages.
 * @param alarms - The alarm entries, already ranked.
 * @param nowMs - The time of the clock.
 * @returns The boxes from left to right.
 */
export function selectAlarmArea(
  state: MessageState,
  alarms: readonly AlarmAreaEntry[],
  nowMs: number,
): readonly AreaBox[] {
  const alarmBoxes = alarms.flatMap((alarm): readonly AreaBox[] => {
    const spec = specOf(alarm.key);
    return spec === undefined
      ? []
      : [{ key: alarm.key, kind: alarm.priority, textKey: spec.textKey }];
  });
  const infoBoxes = messagesOfPlace(state, "alarm", nowMs).flatMap((entry): readonly AreaBox[] => {
    const spec = specOf(entry.key);
    return spec?.kind === "info" ? [{ key: entry.key, kind: "info", textKey: spec.textKey }] : [];
  });
  return [...alarmBoxes, ...infoBoxes].slice(0, MAX_AREA_BOXES);
}
