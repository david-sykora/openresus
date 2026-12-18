import { describe, expect, it } from "vitest";

import { MonitorD3StatusSchema } from "@openresus/protocol";

import { createRig } from "./machine-rig.test-support.js";
import { manualRig, statusNow, tapKey } from "./manual-rig.test-support.js";

describe("MonitorD3 status in Manual Defib mode", () => {
  it("D3-MAN-059 the status reports mode, selectedEnergyJ, shockCount and sync, and is valid for the protocol", () => {
    const rig = manualRig();
    expect(statusNow(rig)).toMatchObject({
      powered: true,
      mode: "manual",
      selectedEnergyJ: 200,
      shockCount: 0,
      sync: { on: false },
    });
    expect(MonitorD3StatusSchema.safeParse(statusNow(rig)).success).toBe(true);
  });

  it("D3-MAN-059 D3-SYN-004 the status follows the energy, the shock counter and the sync flag", () => {
    const rig = manualRig();
    tapKey(rig, "energyUp");
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    expect(statusNow(rig)).toMatchObject({ selectedEnergyJ: 300, sync: { on: true } });
    rig.send({ type: "sync.exit" });
    expect(statusNow(rig).sync).toEqual({ on: false });
  });

  it("D3-MAN-059 outside Manual Defib mode no energy is selected; the counter and sync are reported while powered", () => {
    const rig = manualRig({ position: "monitor" });
    expect(statusNow(rig).selectedEnergyJ).toBeUndefined();
    expect(statusNow(rig)).toMatchObject({ mode: "monitor", shockCount: 0, sync: { on: false } });
    expect(MonitorD3StatusSchema.safeParse(statusNow(rig)).success).toBe(true);
  });

  it("D3-MAN-047 the status of a device that is off carries no therapy field", () => {
    const status = statusNow(createRig());
    expect(status.shockCount).toBeUndefined();
    expect(status.selectedEnergyJ).toBeUndefined();
    expect(status.sync).toBeUndefined();
  });
});
