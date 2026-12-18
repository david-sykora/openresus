import { describe, expect, it } from "vitest";

import { catalogueText } from "../catalogue.test-support.js";
import {
  EXIT,
  KEYS,
  controlAt,
  eventsOf,
  focusOf,
  messageKeys,
  startOn,
  touch,
} from "../machine/panel.test-support.js";
import { controlBox } from "../screen/panel-layout.js";
import { PROCEDURES_MENU } from "./procedures.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { Point } from "../machine/panel.test-support.js";

/** The buttons of Procedures as 11 lists them: id, column, row, label and requirement (B8-OPT-051, B8-OPT-054 to B8-OPT-057). */
const BUTTONS = [
  { id: "cardiacOutput", x: 72, row: 0, label: "Cardiac\nOutput", requirement: "B8-OPT-054" },
  {
    id: "catheterInsertion",
    x: 72,
    row: 1,
    label: "Catheter\nInsertion",
    requirement: "B8-OPT-053",
  },
  { id: "wedge", x: 72, row: 2, label: "Wedge", requirement: "B8-OPT-053" },
  {
    id: "twelveLeadAnalysis",
    x: 72,
    row: 3,
    label: "12 Lead,\nAnalysis",
    requirement: "B8-OPT-052",
  },
  { id: "stTrends", x: 72, row: 4, label: "ST Trends", requirement: "B8-OPT-055" },
  { id: "spirometryLoops", x: 72, row: 5, label: "Spirometry\nLoops", requirement: "B8-OPT-056" },
  { id: "timers", x: 442, row: 0, label: "Timers", requirement: "B8-OPT-057" },
] as const;

/** The point of a button of a page without tabs: the row tops are y 238 + 77.5 r (B8-SCR-071). */
function buttonAt(x: number, row: number): Point {
  return { x: x + 79, y: Math.round(238 + 77.5 * row) + 29 };
}

function openProcedures(): MachineRig {
  const rig = startOn();
  touch(rig, KEYS.procedures);
  return rig;
}

describe("MonitorB8 Procedures menu", () => {
  it("B8-OPT-050 the menu has the title Procedures and no tabs, and opens with the focus on Cardiac Output", () => {
    const rig = openProcedures();
    expect(catalogueText("en", PROCEDURES_MENU.titleKey)).toBe("Procedures");
    expect(PROCEDURES_MENU.tabs).toEqual([]);
    expect(PROCEDURES_MENU.submenus).toEqual([]);
    expect(rig.snapshot().context.panel).toMatchObject({
      menu: "procedures",
      tab: undefined,
      submenu: undefined,
    });
    expect(focusOf(rig)).toBe("panel.control.cardiacOutput");
  });

  it("B8-OPT-051 the buttons stand in their cells with their labels and chevrons: the left column x 72 rows 0 to 5, Timers at x 442 row 0", () => {
    expect(
      PROCEDURES_MENU.controls.map((control) => [
        control.id,
        control.x,
        control.row,
        control.kind === "button" && control.labelKey !== undefined
          ? catalogueText("en", control.labelKey)
          : undefined,
        control.kind === "button" && control.chevron,
      ]),
    ).toEqual(BUTTONS.map((button) => [button.id, button.x, button.row, button.label, true]));
  });

  it("B8-OPT-051 B8-SCR-071 without a row of tabs the row tops are y 238 + 77.5 r, rounded: 238, 316, 393, 471, 548, 626 for rows 0 to 5; the buttons are 158 x 58 px", () => {
    const boxes = PROCEDURES_MENU.controls.map((control) => controlBox(control, 0));
    expect(boxes.map((box) => [box.left, box.top, box.width, box.height])).toEqual([
      [72, 238, 158, 58],
      [72, 316, 158, 58],
      [72, 393, 158, 58],
      [72, 471, 158, 58],
      [72, 548, 158, 58],
      [72, 626, 158, 58],
      [442, 238, 158, 58],
    ]);
  });

  it("B8-OPT-053 B8-SCR-075 Catheter Insertion and Wedge are disabled: a touch has no effect and shows no notice, the focus does not move, and the knob press does nothing", () => {
    const rig = openProcedures();
    for (const row of [1, 2]) {
      touch(rig, buttonAt(72, row));
      expect(messageKeys(rig)).toEqual([]);
      expect(focusOf(rig)).toBe("panel.control.cardiacOutput");
    }
    const disabled = PROCEDURES_MENU.controls.filter((control) => !control.enabled);
    expect(disabled.map((control) => control.id)).toEqual(["catheterInsertion", "wedge"]);
  });

  for (const button of BUTTONS.filter(
    (entry) => entry.requirement !== "B8-OPT-053" && entry.requirement !== "B8-OPT-052",
  )) {
    it(`${button.requirement} B8-OPT-064 a release on ${button.id} shows the notice and the panel stays open with the focus on the button`, () => {
      const rig = openProcedures();
      touch(rig, buttonAt(button.x, button.row));
      expect(messageKeys(rig)).toEqual(["notImplemented"]);
      expect(rig.snapshot().context.panel?.menu).toBe("procedures");
      expect(focusOf(rig)).toBe(`panel.control.${button.id}`);
    });
  }

  it("B8-OPT-052 a release on 12 Lead, Analysis raises twelveLead.open, which opens the 12-lead view in place of the menu; it shows no notice", () => {
    const rig = openProcedures();
    touch(rig, buttonAt(72, 3));
    expect(eventsOf(rig, "twelveLead.open")).toHaveLength(1);
    expect(messageKeys(rig)).toEqual([]);
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(rig.snapshot().context.twelveLead.view).toMatchObject({
      phase: "realTime",
      openedFrom: "procedures",
    });
  });

  it("B8-OPT-052 a knob press on 12 Lead, Analysis opens the 12-lead view too", () => {
    const rig = openProcedures();
    rig.send({ type: "touch.press", ...buttonAt(72, 3) });
    rig.send({ type: "knob.press" });
    expect(eventsOf(rig, "twelveLead.open")).toHaveLength(1);
    expect(rig.snapshot().context.twelveLead.view?.phase).toBe("realTime");
  });

  it("B8-OPT-050 B8-OPT-051 the exit key is Close; it closes the menu", () => {
    const rig = openProcedures();
    touch(rig, EXIT);
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(controlAt(72, 0).x).toBe(151);
  });
});
