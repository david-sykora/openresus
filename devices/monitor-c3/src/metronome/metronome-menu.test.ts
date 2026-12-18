import { describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import {
  highlightedEntry,
  openSoftkeyMenu,
  rotateHighlight,
  stepUp,
} from "../menus/softkey-menu.js";
import {
  METRONOME_MENU_ID,
  METRONOME_OFF_LABEL_KEY,
  MODE_TEXT_KEYS,
  metronomeMenuOf,
  selectionOfEntry,
} from "./metronome-menu.js";
import { METRONOME_MODES } from "./metronome-model.js";

import type { MetronomeMenuView } from "./metronome-menu.js";

const OFF_VIEW: MetronomeMenuView = { mode: undefined, volume: 10, running: false };

describe("the definition of the metronome menu", () => {
  it("C3-CPR-001 has the seven rows Volume <n>, Child cont., Child 15:2, Child 30:2, Adult cont., Adult 30:2, Off on softkey 1 in manual mode", () => {
    const definition = metronomeMenuOf(OFF_VIEW);
    expect(definition.id).toBe(METRONOME_MENU_ID);
    expect(definition.slot).toBe(1);
    expect(definition.modes).toEqual(["aed", "manual"]);
    expect(definition.entries.map((entry) => entry.id)).toEqual([
      "volume",
      "childContinuous",
      "child15to2",
      "child30to2",
      "adultContinuous",
      "adult30to2",
      "off",
    ]);
    expect(definition.appliesAtOnce).toBe(false);
    expect(definition.clockwiseMoves).toBe("down");
    expect(definition.wraps).toBe(true);
  });

  it("C3-CPR-001 opens on Off when the metronome is off and on the row of the running mode otherwise", () => {
    const opening = (view: MetronomeMenuView): string | undefined =>
      highlightedEntry(openSoftkeyMenu(metronomeMenuOf(view)))?.id;
    expect(opening(OFF_VIEW)).toBe("off");
    for (const mode of METRONOME_MODES) {
      expect(opening({ mode, volume: 10, running: true })).toBe(mode);
    }
  });

  it("C3-CPR-006 gives the row Volume <n> the range 3 to 10 and the volume of the mission as its value, not stepped by the softkey", () => {
    const [volume] = metronomeMenuOf({ ...OFF_VIEW, volume: 7 }).entries;
    expect(volume).toMatchObject({
      id: "volume",
      textKey: "device.monitorC3.msg.metronomeVolume",
      stepped: false,
      edit: { min: 3, max: 10, value: 7 },
    });
  });

  it("C3-CPR-002 steps from Off up through the modes and passes over Volume", () => {
    let menu = openSoftkeyMenu(metronomeMenuOf(OFF_VIEW));
    const seen: (string | undefined)[] = [];
    for (let press = 0; press < 7; press += 1) {
      menu = stepUp(menu);
      seen.push(highlightedEntry(menu)?.id);
    }
    expect(seen).toEqual([
      "adult30to2",
      "adultContinuous",
      "child30to2",
      "child15to2",
      "childContinuous",
      "off",
      "adult30to2",
    ]);
  });

  it("C3-CPR-003 turns through all seven rows with the jog dial, clockwise down, and wraps at both ends", () => {
    const opened = openSoftkeyMenu(metronomeMenuOf(OFF_VIEW));
    expect(highlightedEntry(rotateHighlight(opened, 1))?.id).toBe("volume");
    expect(highlightedEntry(rotateHighlight(opened, -1))?.id).toBe("adult30to2");
    const top = rotateHighlight(opened, 1);
    expect(highlightedEntry(rotateHighlight(top, -1))?.id).toBe("off");
  });

  it("C3-CPR-001 C3-MAN-007 names every mode with a menu text of the catalogue", () => {
    expect(METRONOME_MODES.map((mode) => entryOf(MODE_TEXT_KEYS, mode))).toEqual([
      "device.monitorC3.msg.metronomeAdult30",
      "device.monitorC3.msg.metronomeAdultCont",
      "device.monitorC3.msg.metronomeChild30",
      "device.monitorC3.msg.metronomeChild15",
      "device.monitorC3.msg.metronomeChildCont",
    ]);
  });

  it("C3-CPR-023 names the label of softkey 7 in monitoring mode", () => {
    expect(METRONOME_OFF_LABEL_KEY).toBe("device.monitorC3.softkey.metrOff");
  });
});

describe("the selection of an entry", () => {
  it("C3-CPR-005 maps the mode entries and Off to a selection, and the row Volume and unknown entries to none", () => {
    expect(METRONOME_MODES.map((mode) => selectionOfEntry(mode))).toEqual([...METRONOME_MODES]);
    expect(selectionOfEntry("off")).toBe("off");
    expect(selectionOfEntry("volume")).toBeUndefined();
    expect(selectionOfEntry("adult15to2")).toBeUndefined();
    expect(selectionOfEntry("")).toBeUndefined();
  });
});
