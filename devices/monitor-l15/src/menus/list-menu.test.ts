import { describe, expect, it } from "vitest";

import {
  createLeadMenu,
  createSizeMenu,
  highlightedItem,
  moveHighlight,
  stepList,
} from "./list-menu.js";
import { openMenu } from "./menu-engine.js";

describe("list menus", () => {
  it("L15-ECG-012 opens the Lead menu with the current source highlighted", () => {
    const menu = createLeadMenu("limb5", "aVR");
    expect(highlightedItem(menu)).toEqual({
      kind: "lead",
      entry: { kind: "source", source: "aVR" },
    });
    expect(menu.items).toHaveLength(9);
  });

  it("L15-ECG-012 lists 9 entries for the 5-wire cable and 14 for the 12-lead cable, chest leads before the combined entry", () => {
    expect(createLeadMenu("limb5", "II").items).toHaveLength(9);
    const twelve = createLeadMenu("twelveLead", "V3");
    expect(twelve.items).toHaveLength(14);
    expect(twelve.highlighted).toBe(9);
    expect(highlightedItem(twelve)).toEqual({
      kind: "lead",
      entry: { kind: "source", source: "V3" },
    });
    expect(twelve.items.at(-1)).toEqual({ kind: "lead", entry: { kind: "combo" } });
  });

  it("L15-ECG-012 OQ-367 highlights the first entry when channel 1 shows a chest lead the cable does not offer", () => {
    expect(createLeadMenu("limb5", "V3").highlighted).toBe(0);
  });

  it("L15-ECG-012 lists a shorter menu for a short cable and for the therapy electrodes alone", () => {
    expect(createLeadMenu("limb3", "II").items).toHaveLength(5);
    expect(createLeadMenu("none", "paddles").items).toHaveLength(5);
  });

  it("L15-PAC-032 EC04 OQ-161 leaves Paddles out of the Lead menu while the pacer is on", () => {
    const menu = createLeadMenu("limb5", "II", true);
    const sources = menu.items.flatMap((item) =>
      item.kind === "lead" && item.entry.kind === "source" ? [item.entry.source] : [],
    );
    expect(sources).toEqual(["I", "II", "III", "aVR", "aVL", "aVF", "V1"]);
    expect(highlightedItem(menu)).toEqual({
      kind: "lead",
      entry: { kind: "source", source: "II" },
    });
    expect(createLeadMenu("none", "II", true).items).toHaveLength(4);
    expect(createLeadMenu("limb5", "II", false).items).toHaveLength(9);
  });

  it("L15-ECG-003 opens the Size menu with the current size highlighted", () => {
    const menu = createSizeMenu(5);
    expect(menu.items).toHaveLength(8);
    expect(highlightedItem(menu)).toEqual({ kind: "size", index: 5 });
  });

  it("L15-ECG-003 stops the highlight at both ends (OQ-155)", () => {
    const first = createSizeMenu(0);
    expect(moveHighlight(first, -1).highlighted).toBe(0);
    const last = createSizeMenu(7);
    expect(moveHighlight(last, 1).highlighted).toBe(7);
    expect(moveHighlight(first, 1).highlighted).toBe(1);
  });

  it("L15-ECG-002 L15-ECG-012 moves one entry for each detent of the speed dial and closes on press, HOME and timeout", () => {
    const menu = createLeadMenu("limb5", "paddles");
    expect(stepList(menu, { type: "rotate", delta: 3 })?.highlighted).toBe(3);
    expect(stepList(menu, { type: "rotate", delta: -1 })?.highlighted).toBe(0);
    expect(stepList(menu, { type: "press" })).toBeUndefined();
    expect(stepList(menu, { type: "home" })).toBeUndefined();
    expect(stepList(menu, { type: "timeout" })).toBeUndefined();
  });

  it("L15-ECG-012 opens through the menu engine with the state of channel 1", () => {
    const opened = openMenu("lead", {
      channel1: "III",
      cableSet: "limb5",
      sizeIndex: 2,
      cprSetting: "adultNoAirway",
      pacing: false,
    });
    expect(opened.kind === "list" ? opened.highlighted : -1).toBe(3);
    const size = openMenu("size", {
      channel1: "II",
      cableSet: "none",
      sizeIndex: 4,
      cprSetting: "adultNoAirway",
      pacing: false,
    });
    expect(size.kind === "list" ? size.highlighted : -1).toBe(4);
  });
});
