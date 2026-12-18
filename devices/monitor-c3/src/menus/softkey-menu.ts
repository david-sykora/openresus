import type { TranslationKey } from "@openresus/i18n";
import type { MonitorC3Mode, MonitorC3SetupProfile } from "@openresus/protocol";

/** The seven softkeys under the screen, numbered from the left (C3-SCR-041). */
export type SoftkeySlot = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** One entry of a softkey context menu. */
export interface SoftkeyMenuEntry {
  readonly id: string;
  /** The catalogue text of the entry; a row with `edit` shows it with the number in `{n}` (CP07). */
  readonly textKey: TranslationKey;
  /** `false` for an entry that a further press of the softkey passes over (CP03: `Volume <n>`). */
  readonly stepped?: boolean;
  /** A row that holds a number in edit (CP07: `Volume <n>`, 3 to 10). */
  readonly edit?: SoftkeyEdit;
}

/** The number a softkey menu entry can edit. */
export interface SoftkeyEdit {
  readonly min: number;
  readonly max: number;
  readonly value: number;
}

/** Which way a clockwise detent moves the highlight in a softkey menu. */
export type ClockwiseMoves = "down" | "up";

/**
 * A softkey context menu of an area (QRS: C3-ECG-024, metronome: C3-CPR-001, sync: C3-SYN-001).
 * The areas define them; the engine opens, steps, applies and closes them
 * (C3-SCR-056 to C3-SCR-060).
 */
export interface SoftkeyMenuDefinition {
  /** Stable id, given back in the events the menu raises. */
  readonly id: string;
  /** The softkey that opens the menu. */
  readonly slot: SoftkeySlot;
  /** The modes in which the softkey opens it. */
  readonly modes: readonly MonitorC3Mode[];
  /** The entries from the top row to the bottom row. */
  readonly entries: readonly SoftkeyMenuEntry[];
  /** The row highlighted when the menu opens. */
  readonly initialIndex: number;
  /** The QRS exception: every highlighted entry applies at once (C3-SCR-058, C3-ECG-024). */
  readonly appliesAtOnce: boolean;
  /** The QRS menu moves up with a clockwise detent, the others down (C3-CTL-039). */
  readonly clockwiseMoves: ClockwiseMoves;
  /** Whether the jog dial wraps at the ends (the QRS menu stops, CP04 and SY04 wrap). */
  readonly wraps: boolean;
  /** Whether the menu opens in the current setup (the QRS menu needs `qrsPulseTone.enabled`, MO06). */
  readonly enabledBy?: (setup: MonitorC3SetupProfile) => boolean;
}

/** An open softkey context menu (UI24). */
export interface OpenSoftkeyMenu {
  readonly definition: SoftkeyMenuDefinition;
  readonly index: number;
  /** The number in edit (CP07); `undefined` while no row is in edit. */
  readonly editing: number | undefined;
}

/** Opens the menu with the initial highlight of the owning area (UI24, C3-SCR-058). */
export function openSoftkeyMenu(definition: SoftkeyMenuDefinition): OpenSoftkeyMenu {
  return { definition, index: definition.initialIndex, editing: undefined };
}

/** The highlighted entry. */
export function highlightedEntry(menu: OpenSoftkeyMenu): SoftkeyMenuEntry | undefined {
  return menu.definition.entries[menu.index];
}

/**
 * Passes over the entries that a further press of the softkey skips.
 */
function isStepped(entry: SoftkeyMenuEntry | undefined): boolean {
  return entry !== undefined && entry.stepped !== false;
}

/**
 * Moves the highlight one entry up for a further press of the softkey that opened the menu; it
 * wraps from the top to the bottom and passes over entries that are not stepped (UI25, CP03,
 * MO02, SY03).
 *
 * @param menu - The open menu.
 * @returns The menu with the new highlight.
 */
export function stepUp(menu: OpenSoftkeyMenu): OpenSoftkeyMenu {
  const { entries } = menu.definition;
  const count = entries.length;
  for (let offset = 1; offset <= count; offset += 1) {
    const index = (menu.index - offset + count) % count;
    if (isStepped(entries.at(index))) {
      return { ...menu, index, editing: undefined };
    }
  }
  return menu;
}

/**
 * Moves the highlight by a jog detent (UI26, MO04, CP04, SY04): `delta` is the direction of the
 * dial, the definition says whether clockwise moves down or up and whether the dial wraps.
 *
 * @param menu - The open menu.
 * @param delta - The detent.
 * @returns The menu with the new highlight.
 */
export function rotateHighlight(menu: OpenSoftkeyMenu, delta: 1 | -1): OpenSoftkeyMenu {
  const { entries, clockwiseMoves, wraps } = menu.definition;
  const step = clockwiseMoves === "down" ? delta : -delta;
  const next = menu.index + step;
  const index = wraps
    ? (next + entries.length) % entries.length
    : Math.min(Math.max(next, 0), entries.length - 1);
  return { ...menu, index, editing: undefined };
}

/** Starts editing the number of the highlighted entry, if it has one (CP07). */
export function startNumberEdit(menu: OpenSoftkeyMenu): OpenSoftkeyMenu {
  const edit = highlightedEntry(menu)?.edit;
  return edit === undefined ? menu : { ...menu, editing: edit.value };
}

/** Changes the number in edit by one step within its range (CP08). */
export function stepNumberEdit(menu: OpenSoftkeyMenu, delta: 1 | -1): OpenSoftkeyMenu {
  const edit = highlightedEntry(menu)?.edit;
  if (edit === undefined || menu.editing === undefined) {
    return menu;
  }
  return { ...menu, editing: Math.min(Math.max(menu.editing + delta, edit.min), edit.max) };
}
