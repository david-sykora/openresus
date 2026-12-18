import type { TranslationKey } from "@openresus/i18n";

/**
 * The four places in which the monitor shows messages (B8-MSG-001): the alarm area, a parameter
 * window, the waveform area and the 12-lead view.
 */
export type MessagePlace = "alarm" | "param" | "wave" | "lead12";

/**
 * The kind of a message (12-messages-and-sounds, "Message catalogue"): a physiological or technical
 * alarm, an informational message or a status text without an alarm of its own.
 */
export type MessageKind = "phys" | "tech" | "info" | "status";

/** The message is shown while its owning condition holds and removed in the same frame. */
export interface WhileLifetime {
  readonly type: "while";
}

/** The message is removed after a fixed time (B8-MSG-005). */
export interface TimedLifetime {
  readonly type: "timed";
  /** The time in milliseconds after the trigger. */
  readonly durationMs: number;
}

/** The alarm system decides how long the message lasts (05). */
export interface AlarmLifetime {
  readonly type: "alarm";
}

/** The message stays until the next NIBP start, standby or switch-off (B8-MSG-017). */
export interface UntilNextStartLifetime {
  readonly type: "untilNextStart";
}

/** How long a message lasts (B8-MSG-005). */
export type MessageLifetime =
  WhileLifetime | TimedLifetime | AlarmLifetime | UntilNextStartLifetime;

/** One row of the message catalogue of 12-messages-and-sounds. */
export interface MessageSpec<TKey extends string = string> {
  /** The key of the row, for example `leadsOff`. */
  readonly key: TKey;
  /** The catalogue key of the text, `device.monitorB8.msg.<key>` (B8-MSG-009). */
  readonly textKey: TranslationKey;
  /** The places the message is shown in, one or two (B8-MSG-006). */
  readonly places: readonly MessagePlace[];
  readonly kind: MessageKind;
  readonly lifetime: MessageLifetime;
}

/** The lifetime `while` (B8-MSG-005). */
export const WHILE: WhileLifetime = { type: "while" };
/** The lifetime that the alarm system decides (05). */
export const ALARM: AlarmLifetime = { type: "alarm" };
/** The lifetime `until next start` (B8-MSG-017). */
export const UNTIL_NEXT_START: UntilNextStartLifetime = { type: "untilNextStart" };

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
 * One row of the catalogue; the key keeps its literal type so that the keys of all rows form the
 * union {@link MessageSpec}'s `key` of the catalogue.
 *
 * @param key - The key of the row.
 * @param textKey - The catalogue key of the text.
 * @param places - The places of the message.
 * @param kind - The kind of the message.
 * @param lifetime - How long the message lasts.
 * @returns The row.
 */
export function message<const TKey extends string>(
  key: TKey,
  textKey: TranslationKey,
  places: readonly MessagePlace[],
  kind: MessageKind,
  lifetime: MessageLifetime,
): MessageSpec<TKey> {
  return { key, textKey, places, kind, lifetime };
}
