import { afterEach, describe, expect, it } from "vitest";

import { detents, pacerOf, pacerRig, pressKnob } from "./pacer-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  rigs.splice(0).forEach((rig) => {
    rig.stop();
  });
});

/** A Pacer mode rig that the test stops at the end. */
function made(options: Parameters<typeof pacerRig>[0] = {}): MachineRig {
  const rig = pacerRig(options);
  rigs.push(rig);
  return rig;
}

/** Leaves Pacer mode and enters it again: a new entry. */
function reenter(rig: MachineRig): void {
  rig.send({ type: "modeKnob.turn", position: "monitor" });
  rig.send({ type: "modeKnob.turn", position: "pacer" });
}

describe("MonitorD3 pacer setup rows", () => {
  it.each([30, 90, 210] as const)(
    "D3-SET-500 pacer.rate %i ppm is the rate at every entry",
    (rate) => {
      const rig = made({ pacer: { rate } });
      expect(pacerOf(rig).rate).toBe(rate);
      rig.send({ type: "pacer.setRate", rate: rate === 30 ? 35 : 30 });
      reenter(rig);
      expect(pacerOf(rig).rate).toBe(rate);
    },
  );

  it.each([0, 45, 200] as const)(
    "D3-SET-501 pacer.output %i mA is the output at every entry",
    (output) => {
      const rig = made({ pacer: { output } });
      expect(pacerOf(rig).output).toBe(output);
      rig.send({ type: "pacer.setOutput", output: output === 45 ? 50 : 45 });
      reenter(rig);
      expect(pacerOf(rig).output).toBe(output);
    },
  );

  it.each([1, 2, 5] as const)(
    "D3-SET-502 pacer.outputStep %i mA is the step of an output detent at every entry",
    (outputStep) => {
      const rig = made({ pacer: { outputStep, output: 100 } });
      detents(rig, 1);
      pressKnob(rig);
      detents(rig, 1);
      expect(pacerOf(rig).output).toBe(100 + outputStep);
      pressKnob(rig);
      reenter(rig);
      expect(pacerOf(rig)).toMatchObject({ outputStep, output: 100 });
    },
  );

  it("D3-SET-502 the step applies at the limits: 199 mA + 2 mA is 200 mA and 1 mA - 2 mA is 0 mA", () => {
    const high = made({ pacer: { outputStep: 2, output: 199 } });
    detents(high, 1);
    pressKnob(high);
    detents(high, 1);
    expect(pacerOf(high).output).toBe(200);
    const low = made({ pacer: { outputStep: 2, output: 1 } });
    detents(low, 1);
    pressKnob(low);
    detents(low, 1, -1);
    expect(pacerOf(low).output).toBe(0);
  });

  it.each(["demand", "fixed"] as const)(
    "D3-SET-503 pacer.defaultMode %s is the mode at every entry",
    (defaultMode) => {
      const rig = made({ pacer: { defaultMode } });
      expect(pacerOf(rig).mode).toBe(defaultMode);
      rig.send({ type: "pacer.setMode", mode: defaultMode === "demand" ? "fixed" : "demand" });
      reenter(rig);
      expect(pacerOf(rig).mode).toBe(defaultMode);
    },
  );

  it("D3-SET-504 pacer.pulseWidth is stored and has no visible or sent effect (OQ-2334)", () => {
    const short = made({ pacer: { pulseWidth: 20, defaultMode: "fixed", rate: 60 } });
    const long = made({ pacer: { pulseWidth: 40, defaultMode: "fixed", rate: 60 } });
    expect(short.snapshot().context.profile.pacer.pulseWidth).toBe(20);
    expect(long.snapshot().context.profile.pacer.pulseWidth).toBe(40);
    for (const rig of [short, long]) {
      rig.send({ type: "pacer.start" });
      rig.advance(2000);
    }
    expect(
      pacerOf(short).pulses.map((pulse) => pulse.atMs - (pacerOf(short).startedAtMs ?? 0)),
    ).toEqual(pacerOf(long).pulses.map((pulse) => pulse.atMs - (pacerOf(long).startedAtMs ?? 0)));
    expect(short.actions.map((action) => action.type)).toEqual(
      long.actions.map((action) => action.type),
    );
  });

  it("D3-SET-500 a profile that waits for the next switch-on does not change the values of the pacer in force (D3-SET-001)", () => {
    const rig = made({ pacer: { rate: 80 } });
    const profile = rig.snapshot().context.profile;
    rig.send({
      type: "setup.changed",
      profileId: rig.snapshot().context.profileId,
      profile: { ...profile, pacer: { ...profile.pacer, rate: 120 } },
    });
    reenter(rig);
    expect(pacerOf(rig).rate).toBe(80);
  });
});
