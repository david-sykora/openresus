import { afterEach, describe, expect, it } from "vitest";

import { createRig, withBattery, withMains } from "./machine-rig.test-support.js";
import { nibpBlockViewOf, nibpSettingsOf } from "./nibp-selectors.js";
import { doneTones, measuredOf, nibpOf, showCuff } from "./nibp.test-support.js";
import { runningOn, tap } from "./ui.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device in Monitor mode with the cuff on; the clock is at 4 s. */
function running(): MachineRig {
  const rig = runningOn("monitor");
  rigs.push(rig);
  showCuff(rig);
  return rig;
}

describe("MonitorD3 NIBP and the power states", () => {
  it("D3-PWR-021 D3-NBP-011 the switch-off delay stops a running measurement without result, action or tone", () => {
    const rig = running();
    tap(rig, "nibp");
    rig.advance(12_000);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.power()).toBe("shuttingDown");
    expect(nibpOf(rig).phase).toBe("idle");
    rig.advance(60_000);
    expect(measuredOf(rig)).toEqual([]);
    expect(doneTones(rig)).toBe(0);
  });

  it("D3-PWR-021 OQ-2438 the series and STAT end with the switch-off delay; a cancelled delay keeps the results (D3-PWR-022)", () => {
    const rig = running();
    tap(rig, "nibp");
    rig.advance(30_000);
    expect(measuredOf(rig)).toHaveLength(1);
    rig.send({ type: "nibp.stat" });
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(nibpOf(rig).stat).toBeUndefined();
    rig.advance(3000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.power()).toBe("on");
    expect(nibpOf(rig).lastResult).toMatchObject({ systolic: 120 });
    expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now()).prompt).toBe(false);
    rig.advance(120_000);
    expect(measuredOf(rig)).toHaveLength(1);
  });

  it("D3-NBP-017 D3-PWR-090 a new switch-on clears the results, the series and STAT; Interval comes from the profile again", () => {
    const rig = running();
    tap(rig, "nibp");
    rig.advance(30_000);
    expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now()).shown).toMatchObject({ systolic: 120 });
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        nibp: { interval: 5, initialPressureMmHg: 200 },
      },
    });
    expect(nibpSettingsOf(rig.snapshot())).toEqual({ interval: 5, initialPressureMmHg: 200 });
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(20_000);
    expect(rig.power()).toBe("off");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    expect(nibpOf(rig).lastResult).toBeUndefined();
    expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now())).toMatchObject({
      shown: undefined,
      prompt: true,
      modeText: "manual",
    });
    expect(nibpSettingsOf(rig.snapshot())).toEqual({
      interval: "manual",
      initialPressureMmHg: 160,
    });
  });

  it("D3-NBP-017 D3-SET-140 every switch-on starts with the Interval of the profile", () => {
    const rig = runningOn("monitor", { nibp: { interval: 15 } });
    rigs.push(rig);
    expect(nibpSettingsOf(rig.snapshot()).interval).toBe(15);
    expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now()).modeText).toBe("auto");
  });

  it("D3-PWR-034 D3-PWR-090 a restart less than 60 s after a loss of power keeps the NIBP settings but not the results or a cycle", () => {
    const rig = createRig({ setup: withBattery("absent", withMains(true)) });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    showCuff(rig);
    tap(rig, "nibp");
    rig.advance(30_000);
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        nibp: { interval: 5, initialPressureMmHg: 200 },
      },
    });
    tap(rig, "nibp");
    rig.advance(5000);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(rig.power()).toBe("noPower");
    expect(nibpOf(rig).phase).toBe("idle");
    rig.advance(5000);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    rig.advance(4000);
    expect(rig.power()).toBe("on");
    expect(nibpSettingsOf(rig.snapshot())).toEqual({ interval: 5, initialPressureMmHg: 200 });
    expect(nibpOf(rig).lastResult).toBeUndefined();
    expect(nibpOf(rig).series).toBeUndefined();
    rig.advance(10 * 60_000);
    expect(measuredOf(rig)).toHaveLength(1);
  });

  it("D3-PWR-034 a restart of 60 s or more takes the profile: Interval and Initial Pressure start again", () => {
    const rig = createRig({ setup: withBattery("absent", withMains(true)) });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        nibp: { interval: 5, initialPressureMmHg: 200 },
      },
    });
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.advance(61_000);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    rig.advance(4000);
    expect(nibpSettingsOf(rig.snapshot())).toEqual({
      interval: "manual",
      initialPressureMmHg: 160,
    });
  });

  it("D3-NBP-031 D3-PWR-082 a confirmed category change returns Initial Pressure to the factory value of the category; the same category changes nothing", () => {
    const rig = running();
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        nibp: { interval: 5, initialPressureMmHg: 200 },
      },
    });
    rig.send({ type: "category.set", category: "adult" });
    expect(nibpSettingsOf(rig.snapshot()).initialPressureMmHg).toBe(200);
    rig.send({ type: "category.set", category: "pediatric" });
    expect(nibpSettingsOf(rig.snapshot())).toEqual({ interval: 5, initialPressureMmHg: 140 });
    rig.send({ type: "category.set", category: "adult" });
    expect(nibpSettingsOf(rig.snapshot()).initialPressureMmHg).toBe(160);
  });

  it("D3-NBP-030 D3-NBP-032 a change of Initial Pressure applies to the next measurement, not to the running one", () => {
    const rig = running();
    tap(rig, "nibp");
    rig.advance(5000);
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        nibp: { interval: "manual", initialPressureMmHg: 200 },
      },
    });
    expect(nibpOf(rig).run?.targetMmHg).toBe(160);
    rig.advance(30_000);
    tap(rig, "nibp");
    rig.advance(1000);
    rig.advance(5000);
    expect(nibpOf(rig).run?.targetMmHg).toBe(200);
  });

  it("D3-NBP-014 D3-SET-140 a menu change of Interval during a series applies from the next start and lasts until switch-off", () => {
    const rig = runningOn("monitor", { nibp: { interval: 5 } });
    rigs.push(rig);
    showCuff(rig);
    tap(rig, "nibp");
    rig.advance(40_000);
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        nibp: { interval: 10, initialPressureMmHg: 160 },
      },
    });
    expect(nibpOf(rig).series?.dueAt).toBe(rig.clock.now() - 40_000 + 10 * 60_000);
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        nibp: { interval: "manual", initialPressureMmHg: 160 },
      },
    });
    expect(nibpOf(rig).series).toBeUndefined();
    rig.advance(20 * 60_000);
    expect(measuredOf(rig)).toHaveLength(1);
  });
});
