import type { TranslationKey } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { LINE_ITEMS, PRIORITY_MARKS, TECHNICAL_TEXTS } from "./message-keys.js";

import type {
  LineClass,
  LineKey,
  LineStyle,
  TechnicalKey,
  TechnicalPriority,
} from "./message-keys.js";

/** The values a message text interpolates (`System Power-down in {n} sec`, `ECG electrode {x} loose`). */
export type MessageParams = Readonly<Record<string, string | number>>;

/** An active technical text (MS01): one per key and instance, for example one `Battery low` per module. */
export interface TechnicalEntry {
  readonly key: TechnicalKey;
  /** The module or electrode the text is about; 0 for a text that exists once. */
  readonly instance: number;
  readonly params: MessageParams;
  /** The order in which the texts were added or replaced; the newest has the highest value. */
  readonly seq: number;
}

/** An active message-line item (MS04): one per key. */
export interface LineEntry {
  readonly key: LineKey;
  readonly class: LineClass;
  readonly params: MessageParams;
  readonly seq: number;
  /** The time at which a timed item ends; `undefined` for an item that lasts while its state holds. */
  readonly expiresAt: number | undefined;
}

/** The active texts of the region `messages` (13-statechart, "messages"). */
export interface MessageState {
  readonly technical: readonly TechnicalEntry[];
  readonly line: readonly LineEntry[];
  /** Grows with every add, so the order of the texts survives a replacement. */
  readonly counter: number;
}

/** The state of a device without a message (MS07, C3-MSG-021). */
export const EMPTY_MESSAGES: MessageState = { technical: [], line: [], counter: 0 };

const PRIORITY_RANK: Readonly<Record<TechnicalPriority, number>> = { high: 3, medium: 2, low: 1 };
const CLASS_RANK: Readonly<Record<LineClass, number>> = { prompt: 3, status: 2, info: 1 };

function sameText(entry: TechnicalEntry, key: TechnicalKey, instance: number): boolean {
  return entry.key === key && entry.instance === instance;
}

/**
 * Adds a technical text, or replaces the parameters of the active one and makes it the newest
 * again (MS01, MS02).
 *
 * @param state - The active texts.
 * @param key - The technical text.
 * @param instance - The module or electrode; 0 for a text that exists once.
 * @param params - The values of the text.
 * @returns The new state.
 */
export function addTechnical(
  state: MessageState,
  key: TechnicalKey,
  instance: number,
  params: MessageParams,
): MessageState {
  const counter = state.counter + 1;
  const others = state.technical.filter((entry) => !sameText(entry, key, instance));
  return {
    ...state,
    counter,
    technical: [...others, { key, instance, params, seq: counter }],
  };
}

/**
 * Removes a technical text in the frame its condition ends (MS03).
 *
 * @param state - The active texts.
 * @param key - The technical text.
 * @param instance - The module or electrode; every instance of the key when omitted.
 * @returns The new state.
 */
export function removeTechnical(
  state: MessageState,
  key: TechnicalKey,
  instance?: number,
): MessageState {
  return {
    ...state,
    technical: state.technical.filter(
      (entry) => entry.key !== key || (instance !== undefined && entry.instance !== instance),
    ),
  };
}

/**
 * Adds a message-line item, or replaces the active one with the same key and makes it the newest
 * (MS04). A timed item ends `durationMs` after `nowMs`, the catalogue duration when none is given.
 *
 * @param state - The active texts.
 * @param key - The item.
 * @param params - The values of the text.
 * @param nowMs - The time of the clock.
 * @param durationMs - The lifetime of a timed item in milliseconds.
 * @returns The new state.
 */
export function addLine(
  state: MessageState,
  key: LineKey,
  params: MessageParams,
  nowMs: number,
  durationMs?: number,
): MessageState {
  const counter = state.counter + 1;
  const spec = entryOf(LINE_ITEMS, key);
  const lifetime = durationMs ?? spec.durationMs;
  const entry: LineEntry = {
    key,
    class: spec.class,
    params,
    seq: counter,
    expiresAt: lifetime === undefined ? undefined : nowMs + lifetime,
  };
  return { ...state, counter, line: [...state.line.filter((item) => item.key !== key), entry] };
}

/**
 * Removes a message-line item (MS05).
 *
 * @param state - The active texts.
 * @param key - The item.
 * @returns The new state.
 */
export function removeLine(state: MessageState, key: LineKey): MessageState {
  return { ...state, line: state.line.filter((item) => item.key !== key) };
}

/** The technical text the status/alarm line shows (C3-ALM-005, C3-ALM-009). */
export interface TechnicalSelection {
  readonly entry: TechnicalEntry;
  /** The long form in the catalogue (C3-MSG-013). */
  readonly textKey: TranslationKey;
  readonly priority: TechnicalPriority;
  /** The marks `!!!`, `!!` or `!` before the text. */
  readonly marks: string;
  /** The number of active texts, shown as `(<n>)`. */
  readonly count: number;
}

/**
 * Selects the technical text of the status/alarm line: the highest priority, among equal
 * priorities the newest; `count` counts all active texts. With none the line shows the patient
 * label and the time block (C3-ALM-009, C3-ALM-010, C3-MSG-008, OQ-636).
 *
 * @param state - The active texts.
 * @returns The selected text, or `undefined` when none is active.
 */
export function selectTechnicalText(state: MessageState): TechnicalSelection | undefined {
  const ranked = [...state.technical].sort((left, right) => {
    const byPriority =
      entryOf(PRIORITY_RANK, entryOf(TECHNICAL_TEXTS, right.key).priority) -
      entryOf(PRIORITY_RANK, entryOf(TECHNICAL_TEXTS, left.key).priority);
    return byPriority !== 0 ? byPriority : right.seq - left.seq;
  });
  const entry = ranked[0];
  if (entry === undefined) {
    return undefined;
  }
  const { textKey, priority } = entryOf(TECHNICAL_TEXTS, entry.key);
  return {
    entry,
    textKey,
    priority,
    marks: entryOf(PRIORITY_MARKS, priority),
    count: ranked.length,
  };
}

/** The message-line item the line shows (C3-MSG-017). */
export interface LineSelection {
  readonly entry: LineEntry;
  readonly textKey: TranslationKey;
  readonly style: LineStyle;
}

/**
 * Selects the message-line item: the highest class (`prompt`, `status`, `info`), within a class
 * the newest. A timed item that has expired is not shown, also when a higher class hid it while it
 * ran out (C3-MSG-015, C3-MSG-017, OQ-774).
 *
 * @param state - The active texts.
 * @param nowMs - The time of the clock.
 * @returns The selected item, or `undefined` when the line has no content.
 */
export function selectLineItem(state: MessageState, nowMs: number): LineSelection | undefined {
  const shown = state.line
    .filter((item) => item.expiresAt === undefined || item.expiresAt > nowMs)
    .sort((left, right) => {
      const byClass = entryOf(CLASS_RANK, right.class) - entryOf(CLASS_RANK, left.class);
      return byClass !== 0 ? byClass : right.seq - left.seq;
    });
  const entry = shown[0];
  if (entry === undefined) {
    return undefined;
  }
  const { textKey, style } = entryOf(LINE_ITEMS, entry.key);
  return { entry, textKey, style };
}
