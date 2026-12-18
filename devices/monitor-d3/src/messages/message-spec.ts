import type { TranslationKey } from "@openresus/i18n";

/**
 * The seven places in which the device shows messages (D3-MSG-001): the physiological and the
 * technical alarm area, the prompt area of the bottom row, the therapy prompt of the therapy
 * window, the pacer status, a parameter block and a dialog.
 */
export type MessagePlace =
  | "physAlarmArea"
  | "techAlarmArea"
  | "promptArea"
  | "therapyPrompt"
  | "pacerStatus"
  | "param"
  | "dialog";

/**
 * The kind of a message (D3-MSG-007): a physiological or technical alarm message, a text of a
 * place that is not an alarm, the Not Implemented notice or a dialog text.
 */
export type MessageKind = "phys" | "tech" | "status" | "notice" | "dialog";

/** Whether a message is shown by this model (`v1`) or only when its owner triggers it (`owner`) (D3-MSG-014). */
export type MessageUse = "v1" | "owner";

/** The message is shown while its owner's condition holds and removed in the same frame (D3-MSG-008). */
export interface WhileLifetime {
  readonly type: "while";
}

/** The message is removed after a fixed time (D3-MSG-008). */
export interface TimedLifetime {
  readonly type: "timed";
  /** The time in milliseconds after the trigger. */
  readonly durationMs: number;
}

/** The message is removed at a named event (D3-MSG-008). */
export interface UntilLifetime {
  readonly type: "until";
  /** The event that removes it, in words. */
  readonly event: string;
}

/** The alarm rules of 05 decide how long the message lasts, latching included (D3-MSG-008). */
export interface AlarmLifetime {
  readonly type: "alarm";
}

/** How long a message lasts (D3-MSG-008). */
export type MessageLifetime = WhileLifetime | TimedLifetime | UntilLifetime | AlarmLifetime;

/** One row of the message catalogue of 12-messages-and-sounds. */
export interface MessageSpec<TKey extends string = string> {
  /** The key of the row, for example `notImplemented`. */
  readonly key: TKey;
  /** The catalogue key of the text, `device.monitorD3.msg.<key>` (D3-MSG-011). */
  readonly textKey: TranslationKey;
  readonly place: MessagePlace;
  readonly kind: MessageKind;
  readonly lifetime: MessageLifetime;
  readonly use: MessageUse;
  /** The chapter that owns the trigger. */
  readonly owner: string;
}

/** The lifetime `while`. */
export const WHILE: WhileLifetime = { type: "while" };

/** The lifetime `per 05`. */
export const PER_ALARM: AlarmLifetime = { type: "alarm" };

/**
 * The lifetime `timed`.
 *
 * @param durationMs - The time in milliseconds.
 * @returns The lifetime.
 */
export function timed(durationMs: number): TimedLifetime {
  return { type: "timed", durationMs };
}

/**
 * The lifetime `until <event>`.
 *
 * @param event - The event that removes the message.
 * @returns The lifetime.
 */
export function until(event: string): UntilLifetime {
  return { type: "until", event };
}

/**
 * One row of the catalogue; the key keeps its literal type so that the keys of all rows form the
 * union of the keys of the catalogue.
 *
 * @param key - The key of the row.
 * @param textKey - The catalogue key of the text.
 * @param place - The place of the message.
 * @param kind - The kind of the message.
 * @param lifetime - How long the message lasts.
 * @param use - Whether the message is shown.
 * @param owner - The chapter that owns the trigger.
 * @returns The row.
 */
export function message<const TKey extends string>(
  key: TKey,
  textKey: TranslationKey,
  place: MessagePlace,
  kind: MessageKind,
  lifetime: MessageLifetime,
  use: MessageUse,
  owner: string,
): MessageSpec<TKey> {
  return { key, textKey, place, kind, lifetime, use, owner };
}

/**
 * Whether a message of this kind plays an alarm tone, lights the alarm lamp or is affected by Alarm
 * Pause (D3-MSG-007): only the two alarm kinds do; `status`, `notice` and `dialog` texts never do.
 *
 * @param kind - The kind of the message.
 * @returns `true` for `phys` and `tech`.
 */
export function requestsAlarm(kind: MessageKind): boolean {
  return kind === "phys" || kind === "tech";
}

/**
 * Whether this model selects a message (D3-MSG-014): a `v1` row always, an `owner` row only when
 * its owner triggers it.
 *
 * @param spec - The row.
 * @param triggeredByOwner - Whether the owner chapter triggers the message now.
 * @returns `true` when the message may be shown.
 */
export function isSelectable(spec: MessageSpec, triggeredByOwner: boolean): boolean {
  return spec.use === "v1" || triggeredByOwner;
}
