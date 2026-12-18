import { describe, expect, it } from "vitest";

import type { MonitorL15Battery } from "@openresus/protocol";

import { VERY_LOW_FLASH_MS, batteryTileView, glyphOf } from "./battery-view.js";

const charged = (chargePercent: number): MonitorL15Battery => ({ kind: "charged", chargePercent });

describe("glyphOf", () => {
  it.each([
    [100, 4],
    [76, 4],
    [75, 3],
    [51, 3],
    [50, 2],
    [26, 2],
    [25, 1],
    [16, 1],
  ])("L15-SCR-071 shows %s % with %s bars", (percent, bars) => {
    expect(glyphOf(charged(percent), 0)).toEqual({ kind: "charged", bars });
  });

  it.each([5, 10, 15])("L15-SCR-071 shows one pale bar for %s %", (percent) => {
    expect(glyphOf(charged(percent), 0)).toEqual({ kind: "low" });
  });

  it("L15-SCR-071 flashes one red bar below 5 % (OQ-243)", () => {
    expect(glyphOf(charged(4), 0)).toEqual({ kind: "veryLow", lit: true });
    expect(glyphOf(charged(4), VERY_LOW_FLASH_MS / 2)).toEqual({ kind: "veryLow", lit: false });
    expect(glyphOf(charged(4), VERY_LOW_FLASH_MS)).toEqual({ kind: "veryLow", lit: true });
  });

  it("L15-SCR-071 shows a question mark for an unrecognised battery", () => {
    expect(glyphOf({ kind: "unrecognised" }, 0)).toEqual({ kind: "unrecognised" });
  });

  it.each<MonitorL15Battery>([{ kind: "absent" }, { kind: "faulty" }])(
    "L15-SCR-071 shows the grey silhouette for a %j well",
    (battery) => {
      expect(glyphOf(battery, 0)).toEqual({ kind: "absent" });
    },
  );
});

describe("batteryTileView", () => {
  const base = { well: 1, inUse: 1, auxConnected: false, chargingLit: true, nowMs: 0 } as const;

  it("L15-SCR-013 boxes the number of the battery in use", () => {
    expect(batteryTileView({ ...base, battery: charged(80) }).boxed).toBe(true);
    expect(batteryTileView({ ...base, well: 2, battery: charged(80) }).boxed).toBe(false);
  });

  it("L15-SCR-013 boxes no number on auxiliary power", () => {
    expect(batteryTileView({ ...base, auxConnected: true, battery: charged(80) }).boxed).toBe(
      false,
    );
  });

  it("L15-SCR-071 shows the charging bar of a battery that charges on auxiliary power", () => {
    const view = batteryTileView({ ...base, auxConnected: true, battery: charged(80) });
    expect(view.chargingBar).toBe(true);
    expect(
      batteryTileView({ ...base, auxConnected: true, chargingLit: false, battery: charged(80) })
        .chargingBar,
    ).toBe(false);
  });

  it("L15-SCR-071 shows no charging bar for a full battery or without auxiliary power", () => {
    expect(
      batteryTileView({ ...base, auxConnected: true, battery: charged(100) }).chargingBar,
    ).toBeUndefined();
    expect(batteryTileView({ ...base, battery: charged(80) }).chargingBar).toBeUndefined();
  });
});
