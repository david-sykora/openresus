import { describe, expect, it } from "vitest";

import { monitoredMachine } from "../monitoring/rig.test-support.js";
import {
  holdOnToPowerOff,
  powerOn,
  send,
  snapshotOf,
  startMachine,
  tapOn,
} from "./harness.test-support.js";
import { selectScreen } from "./screens.js";

describe("selectScreen", () => {
  it("L15-PWR-001 TOP01 TOP03 TOP04 TOP06 shows no screen while off and the boot frames in order", () => {
    const harness = startMachine();
    expect(selectScreen(snapshotOf(harness))).toBeUndefined();
    tapOn(harness);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-001");
    harness.clock.advanceBy(100);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-002");
    harness.clock.advanceBy(6900);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-003");
    harness.clock.advanceBy(1000);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-004");
  });

  it("L15-PWR-001 TOP11 shows no screen after the device went off", () => {
    const harness = startMachine();
    powerOn(harness);
    holdOnToPowerOff(harness);
    expect(selectScreen(snapshotOf(harness))).toBeUndefined();
  });

  it("L15-SCR-054 UI01 UI06 shows the home screen with the outline once the dial is turned", () => {
    const harness = startMachine();
    powerOn(harness);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-004");
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(selectScreen(snapshotOf(harness))).toBe("SC-005");
    send(harness, { type: "press.home" });
    expect(selectScreen(snapshotOf(harness))).toBe("SC-004");
  });

  it("L15-SCR-051 UI07 UI28 shows the screen of the open menu", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "press.options" });
    expect(selectScreen(snapshotOf(harness))).toBe("SC-082");
    send(harness, { type: "dial.rotate", delta: 1 });
    send(harness, { type: "dial.press" });
    expect(selectScreen(snapshotOf(harness))).toBe("SC-174");
    send(harness, { type: "ui.open", id: "events" });
    expect(selectScreen(snapshotOf(harness))).toBe("SC-140");
  });

  it("L15-SCR-051 UI03 shows the screen of an area menu opened from the outline", () => {
    const harness = startMachine();
    powerOn(harness);
    for (let step = 0; step < 5; step += 1) {
      send(harness, { type: "dial.rotate", delta: 1 });
    }
    expect(snapshotOf(harness).context.outline).toBe("spo2");
    send(harness, { type: "dial.press" });
    expect(selectScreen(snapshotOf(harness))).toBe("SC-074");
    harness.clock.advanceBy(29_999);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-074");
    harness.clock.advanceBy(1);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-004");
  });

  it("L15-SCR-128 L15-MAN-004 L15-MAN-010 L15-MAN-014 SC-040 shows the energy dialog and SC-041 and SC-042 the charge", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.energyUp" });
    expect(selectScreen(snapshotOf(harness))).toBe("SC-040");
    send(harness, { type: "press.charge" });
    expect(selectScreen(snapshotOf(harness))).toBe("SC-041");
    harness.clock.advanceBy(5700);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-042");
  });

  it("L15-SCR-128 L15-MAN-021 SC-043 shows the discharge for 0.3 s and SC-044 Energy Delivered after it", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.charge" });
    harness.clock.advanceBy(5700);
    send(harness, { type: "press.shock" });
    expect(selectScreen(snapshotOf(harness))).toBe("SC-043");
    harness.clock.advanceBy(300);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-044");
    harness.clock.advanceBy(2500);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-004");
  });

  it("L15-SCR-128 L15-MAN-011 L15-MAN-017 SC-045 and SC-046 show the panels of a refused charge", () => {
    const electrodes = monitoredMachine({ attachments: { pads: false } });
    send(electrodes, { type: "press.charge" });
    expect(selectScreen(snapshotOf(electrodes))).toBe("SC-045");
    const cable = monitoredMachine();
    send(cable, { type: "server.cableFault" });
    send(cable, { type: "press.charge" });
    expect(selectScreen(snapshotOf(cable))).toBe("SC-046");
  });

  it("L15-SCR-128 OQ-138 an open menu is shown over a therapy panel", () => {
    const harness = monitoredMachine();
    send(harness, { type: "press.charge" });
    harness.clock.advanceBy(5700);
    send(harness, { type: "press.options" });
    expect(selectScreen(snapshotOf(harness))).toBe("SC-082");
  });
});
