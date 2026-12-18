import { describe, expect, it } from "vitest";

import type { TranslationKey } from "@openresus/i18n";
import { monitorC3FactoryProfile } from "@openresus/protocol";

import { viewOf } from "../monitoring/fixtures.test-support.js";
import { NO_AREA_HOOKS, softkeyMenuFor } from "./area-hooks.js";
import {
  confirmEdit,
  discardEdit,
  highlightedRow,
  moveRow,
  openContextMenu,
  pressOnRow,
  startEdit,
  stepCandidate,
} from "./context-menu.js";
import {
  MONITORING_FIELD_ORDER,
  THERAPY_FIELD_ORDER,
  fieldOrderOf,
  stepField,
} from "./field-order.js";
import { wrapIndex } from "./list-menu.js";
import {
  highlightedEntry,
  openSoftkeyMenu,
  rotateHighlight,
  startNumberEdit,
  stepNumberEdit,
  stepUp,
} from "./softkey-menu.js";

import type { AreaHooks } from "./area-hooks.js";
import type { ContextRow } from "./context-menu.js";
import type { SoftkeyMenuDefinition } from "./softkey-menu.js";

/** Any catalogue text: the engine tests never draw it. */
const TEXT: TranslationKey = "device.monitorC3.softkey.ok";

const ROWS: readonly ContextRow[] = [
  { id: "title", textKey: TEXT, kind: "notice" },
  { id: "lead", textKey: TEXT, kind: "closingValue", valueCount: 3, valueIndex: 1 },
  { id: "speed", textKey: TEXT, kind: "value", valueCount: 2, valueIndex: 0 },
  { id: "filter", textKey: TEXT, kind: "action" },
  { id: "alarm", textKey: TEXT, kind: "action", greyed: true },
  { id: "empty", textKey: TEXT, kind: "value" },
];

const QRS_MENU: SoftkeyMenuDefinition = {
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

const METRONOME_MENU: SoftkeyMenuDefinition = {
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

describe("field highlight order", () => {
  it("C3-SCR-046 highlights curve field 1 first and walks curve fields 1-4, then parameter fields 1-5, wrapping", () => {
    expect(fieldOrderOf("monitoring")).toBe(MONITORING_FIELD_ORDER);
    expect(stepField(MONITORING_FIELD_ORDER, undefined, 1)).toBe("curve1");
    expect(stepField(MONITORING_FIELD_ORDER, "curve4", 1)).toBe("parameter1");
    expect(stepField(MONITORING_FIELD_ORDER, "parameter5", 1)).toBe("curve1");
  });

  it("C3-SCR-046 starts at curve field 1 in either direction and walks back counter-clockwise (OQ-505)", () => {
    expect(stepField(MONITORING_FIELD_ORDER, undefined, -1)).toBe("curve1");
    expect(stepField(MONITORING_FIELD_ORDER, "curve1", -1)).toBe("parameter5");
    expect(stepField(MONITORING_FIELD_ORDER, "parameter1", -1)).toBe("curve4");
  });

  it("C3-SCR-100 walks curve fields 1-2, then parameter fields 1-5 in the therapy modes, never the panel", () => {
    for (const mode of ["aed", "manual", "pacer"] as const) {
      expect(fieldOrderOf(mode)).toBe(THERAPY_FIELD_ORDER);
    }
    expect(THERAPY_FIELD_ORDER).toHaveLength(7);
    expect(stepField(THERAPY_FIELD_ORDER, "curve2", 1)).toBe("parameter1");
    expect(stepField(THERAPY_FIELD_ORDER, "curve1", -1)).toBe("parameter5");
  });

  it("C3-CTL-039 moves to the next field clockwise and to the previous field counter-clockwise", () => {
    expect(stepField(THERAPY_FIELD_ORDER, "parameter2", 1)).toBe("parameter3");
    expect(stepField(THERAPY_FIELD_ORDER, "parameter2", -1)).toBe("parameter1");
  });
});

describe("context menu engine", () => {
  it("C3-SCR-049 opens with the first row highlighted and only the rows of its field", () => {
    const menu = openContextMenu("parameter2", ROWS);
    expect(menu.field).toBe("parameter2");
    expect(menu.row).toBe(0);
    expect(highlightedRow(menu)?.id).toBe("title");
    expect(menu.candidate).toBeUndefined();
  });

  it("C3-SCR-054 stops at the first and the last row", () => {
    let menu = openContextMenu("curve1", ROWS);
    expect(moveRow(menu, -1).row).toBe(0);
    menu = moveRow(moveRow(menu, 1), 1);
    expect(menu.row).toBe(2);
    for (let step = 0; step < 10; step += 1) {
      menu = moveRow(menu, 1);
    }
    expect(menu.row).toBe(ROWS.length - 1);
  });

  it("C3-SCR-101 lets the highlight rest on a greyed row, where a press has no effect", () => {
    let menu = openContextMenu("curve1", ROWS);
    menu = { ...menu, row: 3 };
    menu = moveRow(menu, 1);
    expect(highlightedRow(menu)?.id).toBe("alarm");
    expect(pressOnRow(menu)).toBe("none");
  });

  it("C3-SCR-051 edits a value row, acts on an action row and shows the notice on a notice row", () => {
    const menu = openContextMenu("curve1", ROWS);
    expect(pressOnRow(menu)).toBe("notice");
    expect(pressOnRow({ ...menu, row: 1 })).toBe("edit");
    expect(pressOnRow({ ...menu, row: 2 })).toBe("edit");
    expect(pressOnRow({ ...menu, row: 3 })).toBe("action");
    expect(pressOnRow({ ...menu, row: 5 })).toBe("none");
  });

  it("C3-SCR-051 starts an edit from the shown value, steps within the list and stops at its ends (OQ-598)", () => {
    let menu = { ...openContextMenu("curve1", ROWS), row: 1 };
    menu = startEdit(menu);
    expect(menu.candidate).toBe(1);
    expect(stepCandidate(menu, 1).candidate).toBe(2);
    expect(stepCandidate(stepCandidate(menu, 1), 1).candidate).toBe(2);
    expect(stepCandidate(stepCandidate(menu, -1), -1).candidate).toBe(0);
    expect(stepCandidate(openContextMenu("curve1", ROWS), 1).candidate).toBeUndefined();
  });

  it("C3-SCR-070 discards a value in edit on Back and keeps the shown value", () => {
    const menu = stepCandidate(startEdit({ ...openContextMenu("curve1", ROWS), row: 1 }), 1);
    const left = discardEdit(menu);
    expect(left.candidate).toBeUndefined();
    expect(highlightedRow(left)?.valueIndex).toBe(1);
  });

  it("C3-SCR-054 applies a confirmed value, closes the menu for a closing row only", () => {
    const edited = stepCandidate(startEdit({ ...openContextMenu("curve2", ROWS), row: 1 }), 1);
    const closing = confirmEdit(edited);
    expect(closing.selection).toEqual({ field: "curve2", rowId: "lead", valueIndex: 2 });
    expect(closing.closes).toBe(true);
    expect(highlightedRow(closing.menu)?.valueIndex).toBe(2);
    const plain = confirmEdit(startEdit({ ...openContextMenu("curve2", ROWS), row: 2 }));
    expect(plain.closes).toBe(false);
    expect(plain.selection?.valueIndex).toBe(0);
    expect(confirmEdit(openContextMenu("curve2", ROWS)).selection).toBeUndefined();
  });
});

describe("softkey menu engine", () => {
  it("C3-SCR-058 opens with the initial highlight of the owning area and steps one entry up per press, wrapping", () => {
    let menu = openSoftkeyMenu(QRS_MENU);
    expect(highlightedEntry(menu)?.id).toBe("off");
    const seen: string[] = [];
    for (let press = 0; press < 5; press += 1) {
      menu = stepUp(menu);
      seen.push(highlightedEntry(menu)?.id ?? "");
    }
    expect(seen).toEqual(["4", "6", "8", "10", "off"]);
  });

  it("C3-SCR-058 passes over an entry that a further press of the softkey skips (CP03)", () => {
    let menu = openSoftkeyMenu({ ...METRONOME_MENU, initialIndex: 1 });
    menu = stepUp(menu);
    expect(highlightedEntry(menu)?.id).toBe("off");
    expect(stepUp(openSoftkeyMenu({ ...METRONOME_MENU, initialIndex: 2 })).index).toBe(1);
  });

  it("C3-SCR-058 stays on the entry when no entry can be stepped to", () => {
    const only: SoftkeyMenuDefinition = {
      ...METRONOME_MENU,
      entries: [{ id: "volume", textKey: TEXT, stepped: false }],
      initialIndex: 0,
    };
    expect(stepUp(openSoftkeyMenu(only)).index).toBe(0);
  });

  it("C3-CTL-039 moves the QRS highlight up with a clockwise detent and stops at the ends", () => {
    let menu = openSoftkeyMenu(QRS_MENU);
    menu = rotateHighlight(menu, 1);
    expect(highlightedEntry(menu)?.id).toBe("4");
    menu = rotateHighlight(rotateHighlight(rotateHighlight(rotateHighlight(menu, 1), 1), 1), 1);
    expect(highlightedEntry(menu)?.id).toBe("10");
    expect(rotateHighlight(openSoftkeyMenu(QRS_MENU), -1).index).toBe(4);
  });

  it("C3-SCR-058 moves the other menus down with a clockwise detent and wraps", () => {
    let menu = openSoftkeyMenu(METRONOME_MENU);
    menu = rotateHighlight(menu, 1);
    expect(highlightedEntry(menu)?.id).toBe("volume");
    menu = rotateHighlight(menu, -1);
    expect(highlightedEntry(menu)?.id).toBe("off");
  });

  it("C3-SCR-058 edits the number of a row within its range (CP07, CP08)", () => {
    let menu = rotateHighlight(openSoftkeyMenu(METRONOME_MENU), 1);
    menu = startNumberEdit(menu);
    expect(menu.editing).toBe(7);
    expect(stepNumberEdit(menu, 1).editing).toBe(8);
    const top = { ...menu, editing: 10 };
    expect(stepNumberEdit(top, 1).editing).toBe(10);
    expect(stepNumberEdit({ ...menu, editing: 3 }, -1).editing).toBe(3);
    expect(startNumberEdit(openSoftkeyMenu(METRONOME_MENU)).editing).toBeUndefined();
    expect(stepNumberEdit(openSoftkeyMenu(METRONOME_MENU), 1).editing).toBeUndefined();
  });

  it("C3-SCR-056 finds the menu a softkey opens in a mode and setup, none without a definition", () => {
    const hooks: AreaHooks = { ...NO_AREA_HOOKS, softkeyMenus: () => [QRS_MENU, METRONOME_MENU] };
    const view = viewOf("monitoring");
    expect(softkeyMenuFor(hooks, view, 1)?.id).toBe("qrs");
    expect(softkeyMenuFor(hooks, viewOf("manual"), 1)?.id).toBe("metronome");
    expect(softkeyMenuFor(hooks, view, 2)).toBeUndefined();
    expect(softkeyMenuFor(NO_AREA_HOOKS, view, 1)).toBeUndefined();
  });

  it("C3-SCR-056 does not open a menu whose setup condition is off (MO06)", () => {
    const hooks: AreaHooks = { ...NO_AREA_HOOKS, softkeyMenus: () => [QRS_MENU] };
    const off = {
      ...monitorC3FactoryProfile,
      qrsPulseTone: { ...monitorC3FactoryProfile.qrsPulseTone, enabled: false },
    };
    expect(softkeyMenuFor(hooks, viewOf("monitoring", {}, off), 1)).toBeUndefined();
  });
});

describe("main menu and submenus", () => {
  it("UI16 UI19 wraps the highlight at both ends, one item per detent (OQ-770)", () => {
    expect(wrapIndex(0, -1, 13)).toBe(12);
    expect(wrapIndex(12, 1, 13)).toBe(0);
    expect(wrapIndex(4, 1, 13)).toBe(5);
    expect(wrapIndex(0, 1, 0)).toBe(0);
  });
});
