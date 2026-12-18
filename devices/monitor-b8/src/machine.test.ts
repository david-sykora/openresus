import { afterEach, describe, expect, it } from "vitest";

import { isPowered, monitorB8Machine } from "./machine/index.js";
import { createRig } from "./machine/machine-rig.test-support.js";

import type { MachineRig } from "./machine/machine-rig.test-support.js";

const rigs: MachineRig[] = [];

function start(): MachineRig {
  const rig = createRig();
  rigs.push(rig);
  return rig;
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

describe("MonitorB8 machine", () => {
  it("B8-PWR-002 starts in the standby state", () => {
    const rig = start();
    expect(rig.snapshot().matches("standby")).toBe(true);
    expect(isPowered(rig.snapshot())).toBe(false);
  });

  it("B8-CTL-041 switches on when press.power arrives in standby", () => {
    const rig = start();
    rig.send({ type: "press.power" });
    expect(rig.snapshot().matches("starting")).toBe(true);
    expect(isPowered(rig.snapshot())).toBe(true);
  });

  it("B8-PWR-001 goes back to standby with the second press of the window", () => {
    const rig = start();
    rig.send({ type: "press.power" });
    rig.advance(81_000);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.snapshot().matches("standby")).toBe(true);
    expect(isPowered(rig.snapshot())).toBe(false);
  });

  it("has exactly the six power states of 03-power-and-setup besides its start state", () => {
    expect(Object.keys(monitorB8Machine.config.states ?? {}).sort()).toEqual([
      "init",
      "noPower",
      "on",
      "powerFail",
      "standby",
      "starting",
    ]);
  });
});
