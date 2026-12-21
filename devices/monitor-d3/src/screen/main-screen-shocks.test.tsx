import { cleanup, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { brightnessOf, paletteOf } from "../machine/index.js";
import { chargeFully, manualRig, tapKey } from "../machine/manual-rig.test-support.js";
import { ManualScheduler, installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { Screen } from "./Screen.js";
import { translator } from "./screen.test-support.js";
import { sweepConfigOf } from "./sweep.js";

import type { MachineSnapshot } from "../machine/index.js";
import type * as SweepModule from "./sweep.js";

vi.mock("./sweep.js", async (importOriginal) => {
  const original = await importOriginal<typeof SweepModule>();
  return { ...original, sweepConfigOf: vi.fn(original.sweepConfigOf) };
});

beforeEach(installCanvasStub);
afterEach(() => {
  cleanup();
  restoreCanvas();
  vi.mocked(sweepConfigOf).mockClear();
});

const RAIL_MV = 4;

describe("MonitorD3 main screen: the shocks of the machine reach the ECG row", () => {
  it("D3-ECG-249 the ECG row of the main screen draws the shocks of the machine state: the sampler reads them at every request", () => {
    const rig = manualRig();
    const [snapshot, setSnapshot] = createSignal<MachineSnapshot>(rig.snapshot());
    const [tick, setTick] = createSignal(rig.clock.now());
    render(() => (
      <Screen
        view="main"
        powerState="on"
        powered
        palette={paletteOf(snapshot())}
        brightness={brightnessOf(snapshot())}
        countdown={10}
        i18n={translator()}
        main={{
          snapshot,
          tick,
          clock: rig.clock,
          scheduler: new ManualScheduler(),
          panelOpen: false,
        }}
      />
    ));
    const sample = vi
      .mocked(sweepConfigOf)
      .mock.calls.map(([spec]) => spec)
      .find((spec) => spec.kind === "ecg1")?.sample;
    expect(sample).toBeDefined();
    const shocked = (atMs: number): number => Math.abs(sample?.(atMs, 1).at(0) ?? 0);
    const before = rig.clock.now();
    expect(shocked(before + 50)).not.toBe(RAIL_MV);
    chargeFully(rig);
    tapKey(rig, "shock");
    const shockAt = rig.clock.now();
    setSnapshot(rig.snapshot());
    setTick(shockAt);
    expect(rig.snapshot().context.therapy.shockTimesMs).toEqual([shockAt]);
    expect(shocked(shockAt + 50)).toBe(RAIL_MV);
    expect(shocked(shockAt - 100)).not.toBe(RAIL_MV);
  });
});
