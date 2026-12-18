import { describe, expect, it } from "vitest";

import { SessionTimeMsSchema } from "@openresus/protocol";

import { SYNC_MENU_ID, modeOfEntry, syncMenuOf } from "./sync-menu.js";
import { SYNC_MODES } from "./sync-model.js";
import {
  appliedModeText,
  selectedModeText,
  syncChangedActionOf,
  syncSettingText,
} from "./sync-report.js";

describe("the sync menu definition", () => {
  it("C3-SYN-001 has three rows from the top Async., Sync., Auto Sync. on softkey 2 of manual mode, applied at the close, wrapping, clockwise down", () => {
    const menu = syncMenuOf({ mode: "autoSync" });
    expect(menu).toMatchObject({
      id: SYNC_MENU_ID,
      slot: 2,
      modes: ["manual"],
      appliesAtOnce: false,
      clockwiseMoves: "down",
      wraps: true,
    });
    expect(menu.entries.map((entry) => entry.id)).toEqual(SYNC_MODES);
  });

  it.each([
    ["async", 0],
    ["sync", 1],
    ["autoSync", 2],
  ] as const)("C3-SYN-001 highlights the stored mode %s at row %s", (mode, index) => {
    expect(syncMenuOf({ mode }).initialIndex).toBe(index);
  });

  it("C3-SYN-003 maps a menu entry to its mode and an unknown entry to none", () => {
    expect(SYNC_MODES.map(modeOfEntry)).toEqual(SYNC_MODES);
    expect(modeOfEntry("volume")).toBeUndefined();
    expect(modeOfEntry("")).toBeUndefined();
  });
});

describe("the texts and the action of a mode", () => {
  it("C3-SYN-012 C3-SYN-017 names the modes Async, Sync and Auto in the event log", () => {
    expect(SYNC_MODES.map(selectedModeText)).toEqual(["Async", "Sync", "Auto"]);
    expect(SYNC_MODES.map(syncSettingText)).toEqual([
      "Sync setting: Async",
      "Sync setting: Sync",
      "Sync setting: Auto",
    ]);
    expect([true, false].map(appliedModeText)).toEqual(["Sync", "Async"]);
  });

  it("C3-SYN-017 OQ-713 maps the modes to the syncChanged payloads", () => {
    const at = SessionTimeMsSchema.parse(42);
    expect(syncChangedActionOf("async", at)).toEqual({ type: "syncChanged", on: false, at });
    expect(syncChangedActionOf("sync", at)).toEqual({
      type: "syncChanged",
      on: true,
      mode: "sync",
      at,
    });
    expect(syncChangedActionOf("autoSync", at)).toEqual({
      type: "syncChanged",
      on: true,
      mode: "autoSync",
      at,
    });
  });
});
