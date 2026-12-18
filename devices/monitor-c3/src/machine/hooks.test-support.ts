import type { TranslationKey } from "@openresus/i18n";

import { NO_AREA_HOOKS } from "../menus/area-hooks.js";
import { BLANK_LINE } from "../menus/softkey-label.js";

import type { AreaHooks } from "../menus/area-hooks.js";
import type { ContextRow } from "../menus/context-menu.js";
import type { SoftkeyLabel } from "../menus/softkey-label.js";
import type { SoftkeyMenuDefinition } from "../menus/softkey-menu.js";

/** Any catalogue text: the engine tests never draw it. */
export const TEXT: TranslationKey = "device.monitorC3.softkey.ok";

/** The rows of the context menu of a test field. */
export const TEST_ROWS: readonly ContextRow[] = [
  { id: "title", textKey: TEXT, kind: "notice" },
  { id: "lead", textKey: TEXT, kind: "closingValue", valueCount: 3, valueIndex: 0 },
  { id: "speed", textKey: TEXT, kind: "value", valueCount: 3, valueIndex: 1 },
  { id: "filter", textKey: TEXT, kind: "action" },
  { id: "alarm", textKey: TEXT, kind: "action", greyed: true },
];

/** A QRS-like softkey menu: bottom to top Off, 4, 6, 8, 10; every entry applies at once. */
export const QRS_MENU: SoftkeyMenuDefinition = {
  id: "qrs",
  slot: 1,
  modes: ["monitoring"],
  entries: [
    { id: "10", textKey: TEXT },
    { id: "8", textKey: TEXT },
    { id: "6", textKey: TEXT },
    { id: "4", textKey: TEXT },
    { id: "off", textKey: TEXT },
  ],
  initialIndex: 4,
  appliesAtOnce: true,
  clockwiseMoves: "up",
  wraps: false,
  enabledBy: (setup) => setup.qrsPulseTone.enabled,
};

/** A metronome-like softkey menu with a row that holds a number. */
export const METRONOME_MENU: SoftkeyMenuDefinition = {
  id: "metronome",
  slot: 1,
  modes: ["aed", "manual"],
  entries: [
    { id: "volume", textKey: TEXT, stepped: false, edit: { min: 3, max: 10, value: 7 } },
    { id: "childCont", textKey: TEXT },
    { id: "adult30", textKey: TEXT },
    { id: "off", textKey: TEXT },
  ],
  initialIndex: 3,
  appliesAtOnce: false,
  clockwiseMoves: "down",
  wraps: true,
};

/** A sync-like softkey menu in manual mode on slot 2. */
export const SYNC_MENU: SoftkeyMenuDefinition = {
  id: "sync",
  slot: 2,
  modes: ["manual"],
  entries: [
    { id: "async", textKey: TEXT },
    { id: "sync", textKey: TEXT },
    { id: "auto", textKey: TEXT },
  ],
  initialIndex: 2,
  appliesAtOnce: false,
  clockwiseMoves: "down",
  wraps: true,
};

const LABEL: SoftkeyLabel = { kind: "text", textKey: TEXT };

/** Labels in slots 1 to 6 of every mode, slot 7 blank. */
const LABELLED_LINE: readonly SoftkeyLabel[] = [
  LABEL,
  LABEL,
  LABEL,
  LABEL,
  LABEL,
  LABEL,
  BLANK_LINE[0] ?? LABEL,
];

/** Hooks of the areas as the tests need them: context menus, a main menu, softkey menus and labels. */
export const TEST_HOOKS: AreaHooks = {
  ...NO_AREA_HOOKS,
  contextMenu: (field) => (field === "curve3" ? undefined : TEST_ROWS),
  mainMenu: [
    { id: "alarms", textKey: TEXT },
    { id: "signals", textKey: TEXT },
    { id: "system", textKey: TEXT },
  ],
  subMenu: (item) =>
    item === "alarms"
      ? [
          { id: "limits", textKey: TEXT },
          { id: "volume", textKey: TEXT },
        ]
      : [{ id: "entry", textKey: TEXT }],
  softkeyMenus: () => [QRS_MENU, METRONOME_MENU, SYNC_MENU],
  modeSoftkeys: () => LABELLED_LINE,
  changesLabels: (_view, slot) => slot === 6,
};
