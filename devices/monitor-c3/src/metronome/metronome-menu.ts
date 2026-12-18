import type { TranslationKey } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { METRONOME_MODES } from "./metronome-model.js";

import type {
  SoftkeyMenuDefinition,
  SoftkeyMenuEntry,
  SoftkeySlot,
} from "../menus/softkey-menu.js";
import type { MetronomeMode } from "./metronome-model.js";
import type { MetronomeSelection } from "./metronome-step.js";

/** The id of the metronome softkey context menu (C3-CPR-001). */
export const METRONOME_MENU_ID = "metronome";

/** The ids of the entries `Volume <n>` and `Off`; the five patterns use the names of the modes. */
export const VOLUME_ENTRY_ID = "volume";
export const OFF_ENTRY_ID = "off";

/** The volume steps of the row `Volume <n>` (C3-CPR-006). */
export const MENU_VOLUME_MIN = 3;
const MENU_VOLUME_MAX = 10;

/** The softkey that reads `Metr. off` in monitoring mode while the metronome runs (C3-CPR-023). */
export const METRONOME_OFF_SLOT: SoftkeySlot = 7;

/** The label of softkey 7 in monitoring mode while the metronome runs (C3-CPR-023). */
export const METRONOME_OFF_LABEL_KEY: TranslationKey = "device.monitorC3.softkey.metrOff";

/** What the metronome menu looks at: the mode that runs or waits, the compression tone volume and whether tones sound. */
export interface MetronomeMenuView {
  /** The mode of the region; `undefined` while the metronome is off. */
  readonly mode: MetronomeMode | undefined;
  /** The compression tone volume of the mission, the number the row `Volume <n>` shows. */
  readonly volume: number;
  /** The region is in `met.compressions` or `met.ventilation` (C3-CPR-023). */
  readonly running: boolean;
}

/** The menu text of each mode (C3-CPR-001, also the text of the panel line, C3-MAN-007). */
export const MODE_TEXT_KEYS: Readonly<Record<MetronomeMode, TranslationKey>> = {
  childContinuous: "device.monitorC3.msg.metronomeChildCont",
  child15to2: "device.monitorC3.msg.metronomeChild15",
  child30to2: "device.monitorC3.msg.metronomeChild30",
  adultContinuous: "device.monitorC3.msg.metronomeAdultCont",
  adult30to2: "device.monitorC3.msg.metronomeAdult30",
};

/** The rows of the mode, from the top: `Child cont.` to `Adult 30:2` (C3-CPR-001). */
const MODES_TOP_DOWN: readonly MetronomeMode[] = [
  "childContinuous",
  "child15to2",
  "child30to2",
  "adultContinuous",
  "adult30to2",
];

function modeEntry(mode: MetronomeMode): SoftkeyMenuEntry {
  return { id: mode, textKey: entryOf(MODE_TEXT_KEYS, mode) };
}

/** The row index of the row `Off`, the last one (C3-CPR-001). */
const OFF_INDEX = MODES_TOP_DOWN.length + 1;

/**
 * The metronome softkey context menu on softkey 1 (C3-CPR-001): seven rows from the top `Volume
 * <n>`, `Child cont.`, `Child 15:2`, `Child 30:2`, `Adult cont.`, `Adult 30:2`, `Off`. The running
 * mode (or `Off`) is highlighted when it opens; a further press of the softkey moves up over the
 * modes and skips `Volume <n>` (CP03), the jog dial moves over all seven rows and wraps (CP04);
 * the highlighted mode applies when the menu closes (CP05, CP06). It exists in AED and manual mode.
 *
 * @param view - The state of the metronome.
 * @returns The definition.
 */
export function metronomeMenuOf(view: MetronomeMenuView): SoftkeyMenuDefinition {
  const index = MODES_TOP_DOWN.findIndex((mode) => mode === view.mode);
  return {
    id: METRONOME_MENU_ID,
    slot: 1,
    modes: ["aed", "manual"],
    entries: [
      {
        id: VOLUME_ENTRY_ID,
        textKey: "device.monitorC3.msg.metronomeVolume",
        stepped: false,
        edit: { min: MENU_VOLUME_MIN, max: MENU_VOLUME_MAX, value: view.volume },
      },
      ...MODES_TOP_DOWN.map(modeEntry),
      { id: OFF_ENTRY_ID, textKey: "device.monitorC3.msg.metronomeMenuOff" },
    ],
    initialIndex: index === -1 ? OFF_INDEX : index + 1,
    appliesAtOnce: false,
    clockwiseMoves: "down",
    wraps: true,
  };
}

/**
 * The mode or `off` that a menu entry stands for.
 *
 * @param entryId - The id of an entry of the metronome menu.
 * @returns The selection, or `undefined` for the row `Volume <n>` and for an unknown entry.
 */
export function selectionOfEntry(entryId: string): MetronomeSelection | undefined {
  if (entryId === OFF_ENTRY_ID) {
    return "off";
  }
  return METRONOME_MODES.find((mode) => mode === entryId);
}
