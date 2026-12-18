import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { rowIdsOf } from "../screen/mode-layout.js";
import { createRig, createRunningRig, withBattery, withMains } from "./machine-rig.test-support.js";
import { modeOf, rowOriginOf } from "./selectors.js";

import type { RowId } from "../screen/mode-layout.js";
import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** The origins of the rows a mode shows, by row id. */
function originsOf(rig: MachineRig, ids: readonly RowId[]): readonly (readonly [RowId, number])[] {
  return ids.map((id) => [id, rowOriginOf(rig.snapshot(), id)]);
}

/** Moves the fake clock to a session time. */
function at(rig: MachineRig, ms: number): void {
  rig.advance(ms - rig.clock.now());
}

/** A device with the auxiliary CO2 row switched on into a mode at a session time; `settled` runs it past the start-up and the lamp test. */
function switchedOn(
  position: "monitor" | "manual" | "pacer" | "aed",
  turnMs: number,
  settled = true,
  base: MonitorD3SetupProfile = withMains(true),
): MachineRig {
  const setup = { ...base, manual: { ...base.manual, monitorPara: "co2" as const } };
  const rig = createRig({ setup });
  rigs.push(rig);
  at(rig, turnMs);
  rig.send({ type: "modeKnob.turn", position });
  if (settled) {
    rig.advance(4000);
  }
  return rig;
}

/** A device on mains with the auxiliary CO2 row, switched on into a mode and run past the start-up. */
function running(position: "monitor" | "manual" | "pacer" | "aed"): MachineRig {
  const setup = {
    ...withMains(true),
    manual: { ...monitorD3FactoryProfile.manual, monitorPara: "co2" as const },
  };
  const rig = createRunningRig(position, { setup });
  rigs.push(rig);
  return rig;
}

describe("MonitorD3 row origins", () => {
  it("D3-SCR-118 the rows of the mode start at the switch-on turn: the time of the turn, not of the main screen 2 s later", () => {
    const rig = createRig({ setup: withMains(true) });
    rigs.push(rig);
    rig.advance(1234);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(2500);
    expect(originsOf(rig, rowIdsOf("monitor", "off"))).toEqual([
      ["wave1", 1234],
      ["wave2", 1234],
      ["wave3", 1234],
    ]);
  });

  it("D3-SCR-118 D3-SCR-020 Monitor to Manual Defib: wave1 stays on the screen and keeps its write position, the auxiliary row is new and starts at the change", () => {
    const rig = running("monitor");
    rig.advance(3000);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(originsOf(rig, ["wave1", "auxWave"])).toEqual([
      ["wave1", 0],
      ["auxWave", 7000],
    ]);
  });

  it("D3-SCR-118 D3-SCR-020 Monitor to Pacer: wave1 and wave2 keep their boxes and their write positions", () => {
    const rig = running("monitor");
    rig.advance(3000);
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(originsOf(rig, ["wave1", "wave2"])).toEqual([
      ["wave1", 0],
      ["wave2", 0],
    ]);
  });

  it("D3-SCR-118 Manual Defib to Monitor: wave1 stays, wave2 and wave3 start at the change; the auxiliary row is gone and starts again when it returns", () => {
    const rig = running("manual");
    rig.advance(1000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(originsOf(rig, ["wave1", "wave2", "wave3"])).toEqual([
      ["wave1", 0],
      ["wave2", 5000],
      ["wave3", 5000],
    ]);
    rig.advance(2000);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(originsOf(rig, ["wave1", "auxWave"])).toEqual([
      ["wave1", 0],
      ["auxWave", 7000],
    ]);
  });

  it("D3-SCR-118 Pacer back to Monitor: wave3 is new, wave1 and wave2 keep their origins", () => {
    const rig = running("pacer");
    rig.advance(1500);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(originsOf(rig, ["wave1", "wave2", "wave3"])).toEqual([
      ["wave1", 0],
      ["wave2", 0],
      ["wave3", 5500],
    ]);
  });

  it("D3-SCR-118 a cancelled switch-off keeps the rows: the mission goes on and so do the sweeps of the mode", () => {
    const rig = running("monitor");
    rig.advance(1000);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(3000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(originsOf(rig, ["wave1", "wave3"])).toEqual([
      ["wave1", 0],
      ["wave3", 0],
    ]);
  });

  it("D3-SCR-118 a new switch-on after a switch-off starts every row of the mode again at the new turn", () => {
    const rig = running("monitor");
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(10_000 + 2500 + 100);
    expect(rig.power()).toBe("off");
    rig.advance(5000);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(originsOf(rig, ["wave1", "auxWave"])).toEqual([
      ["wave1", rig.clock.now()],
      ["auxWave", rig.clock.now()],
    ]);
  });

  it("D3-SCR-118 a row without an entry reads the switch-on turn of the mission", () => {
    const rig = createRig();
    rigs.push(rig);
    expect(rowOriginOf(rig.snapshot(), "wave1")).toBe(0);
  });

  it("D3-SCR-118 D3-PWR-022 PW10 a turn back to another mode during the switch-off countdown enters it as at a mode change: Manual Defib with CO2, off at 10 s, Monitor at 12 s gives wave2 and wave3 at 12 000 and wave1 its origin, and Manual Defib at 20 s gives the auxiliary row 20 000", () => {
    const rig = switchedOn("manual", 0);
    at(rig, 10_000);
    rig.send({ type: "modeKnob.turn", position: "off" });
    at(rig, 12_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.power()).toBe("on");
    expect(originsOf(rig, rowIdsOf("monitor", "co2"))).toEqual([
      ["wave1", 0],
      ["wave2", 12_000],
      ["wave3", 12_000],
    ]);
    at(rig, 20_000);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(originsOf(rig, ["wave1", "auxWave"])).toEqual([
      ["wave1", 0],
      ["auxWave", 20_000],
    ]);
  });

  it("D3-SCR-118 PW06 D3-PWR-015 a turn during the start-up settles the rows to the mode of the knob at the end: rows both modes show keep the origin of the turn, rows the turn adds start at the second turn, rows of the abandoned mode are gone", () => {
    const rig = switchedOn("monitor", 0, false);
    at(rig, 1000);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(rig.power()).toBe("starting");
    at(rig, 2000);
    expect(modeOf(rig.snapshot())).toBe("manual");
    expect(originsOf(rig, rowIdsOf("manual", "co2"))).toEqual([
      ["wave1", 0],
      ["auxWave", 1000],
    ]);
    expect(rig.snapshot().context.rowOrigins).toEqual({ wave1: 0, auxWave: 1000 });
    at(rig, 10_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(originsOf(rig, ["wave1", "wave2", "wave3"])).toEqual([
      ["wave1", 0],
      ["wave2", 10_000],
      ["wave3", 10_000],
    ]);
    expect(rig.snapshot().context.rowOrigins).toEqual({ wave1: 0, wave2: 10_000, wave3: 10_000 });
  });

  it("D3-SCR-118 PW06 a turn during the start-up back to the first mode drops the rows of the abandoned mode: Monitor, Manual Defib, Monitor", () => {
    const rig = switchedOn("monitor", 0, false);
    at(rig, 500);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    at(rig, 900);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    at(rig, 2000);
    expect(rig.snapshot().context.rowOrigins).toEqual({ wave1: 0, wave2: 900, wave3: 900 });
  });

  it("D3-SCR-118 PW07 a turn to off during the start-up and a new switch-on start every row of the new mode at the new turn", () => {
    const rig = switchedOn("monitor", 0, false);
    at(rig, 500);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.power()).toBe("off");
    at(rig, 3000);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(rig.snapshot().context.rowOrigins).toEqual({ wave1: 3000, auxWave: 3000 });
  });

  it("D3-SCR-118 PW13 the turn to a mode during the closing phase switches on again at the end of the phase: every row of the mode starts then", () => {
    const rig = switchedOn("monitor", 0);
    at(rig, 5000);
    rig.send({ type: "modeKnob.turn", position: "off" });
    at(rig, 15_000);
    expect(rig.snapshot().matches({ shuttingDown: "closing" })).toBe(true);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    at(rig, 17_500);
    expect(rig.power()).toBe("starting");
    expect(rig.snapshot().context.rowOrigins).toEqual({ wave1: 17_500, auxWave: 17_500 });
  });

  it("D3-SCR-118 PW15 PW16 a restart after a loss of power starts every row of the mode at the restart, whether the settings are kept or not", () => {
    for (const lossMs of [10_000, 60_000]) {
      const rig = switchedOn("manual", 0, true, withBattery("absent", withMains(true)));
      at(rig, 5000);
      rig.send({ type: "server.setMains", on: false, source: "instructor" });
      expect(rig.power()).toBe("noPower");
      at(rig, 5000 + lossMs);
      rig.send({ type: "server.setMains", on: true, source: "instructor" });
      expect(rig.power()).toBe("starting");
      expect(rig.snapshot().context.rowOrigins).toEqual({
        wave1: 5000 + lossMs,
        auxWave: 5000 + lossMs,
      });
    }
  });
});
