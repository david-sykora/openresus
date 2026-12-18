import { afterEach, describe, expect, it } from "vitest";

import { createRig, withBattery, withMains } from "./machine-rig.test-support.js";
import { nibpFactsOf } from "./nibp-selectors.js";
import { doneTones, failedOf, measuredOf, nibpOf, showCuff } from "./nibp.test-support.js";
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

describe("MonitorD3 NIBP instructor commands in every power state", () => {
  it("D3-NBP-040 OQ-2443 setNextNibpFailure is handled while the device is off and a switch-on does not clear it", () => {
    const rig = createRig({ setup: withMains(true) });
    rigs.push(rig);
    rig.send({ type: "nibp.armFailure", kind: "weakPulse" });
    expect(rig.snapshot().context.nextNibpFailure).toBe("weakPulse");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.power()).toBe("starting");
    expect(rig.snapshot().context.nextNibpFailure).toBe("weakPulse");
    rig.advance(4000);
    expect(rig.power()).toBe("on");
    expect(rig.snapshot().context.nextNibpFailure).toBe("weakPulse");
    showCuff(rig);
    tap(rig, "nibp");
    rig.advance(27_000);
    expect(failedOf(rig)).toHaveLength(1);
    expect(failedOf(rig)[0]?.kind).toBe("weakPulse");
  });

  it("D3-NBP-040 OQ-2443 an armed failure is handled during the switch-off delay, in off and in noPower", () => {
    const rig = runningOn("monitor", {});
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.power()).toBe("shuttingDown");
    rig.send({ type: "nibp.armFailure", kind: "motion" });
    expect(rig.snapshot().context.nextNibpFailure).toBe("motion");
    rig.send({ type: "nibp.armFailure", kind: null });
    expect(rig.snapshot().context.nextNibpFailure).toBeUndefined();
    rig.advance(20_000);
    expect(rig.power()).toBe("off");
    rig.send({ type: "nibp.armFailure", kind: "timeOut" });
    expect(rig.snapshot().context.nextNibpFailure).toBe("timeOut");
    const dark = createRig({ setup: withBattery("absent", withMains(false)) });
    rigs.push(dark);
    dark.send({ type: "modeKnob.turn", position: "monitor" });
    expect(dark.power()).toBe("noPower");
    dark.send({ type: "nibp.armFailure", kind: "airLeak" });
    expect(dark.snapshot().context.nextNibpFailure).toBe("airLeak");
  });

  it("D3-NBP-040 a kind arms the failure and null clears it", () => {
    const rig = running();
    rig.send({ type: "nibp.armFailure", kind: "overpressure" });
    expect(rig.snapshot().context.nextNibpFailure).toBe("overpressure");
    rig.send({ type: "nibp.armFailure", kind: null });
    expect(rig.snapshot().context.nextNibpFailure).toBeUndefined();
  });

  it("D3-NBP-040 NB12 failNibpNow while no measurement runs changes nothing, the armed failure included, and sends nothing", () => {
    const rig = running();
    rig.send({ type: "nibp.armFailure", kind: "airLeak" });
    const before = nibpOf(rig);
    rig.send({ type: "nibp.failNow", kind: "motion" });
    expect(nibpOf(rig)).toBe(before);
    expect(rig.snapshot().context.nextNibpFailure).toBe("airLeak");
    expect(failedOf(rig)).toEqual([]);
  });

  it("D3-NBP-040 NB12 failNibpNow fails each running state: starting, inflating and deflating", () => {
    for (const waitMs of [500, 5000, 15_000]) {
      const rig = running();
      tap(rig, "nibp");
      rig.advance(waitMs);
      rig.send({ type: "nibp.failNow", kind: "timeOut" });
      expect(failedOf(rig), String(waitMs)).toEqual([
        { type: "nibpFailed", kind: "timeOut", at: rig.clock.now() },
      ]);
      expect(nibpFactsOf(rig.snapshot()).condition?.key, String(waitMs)).toBe("nibpTimeOut");
      expect(nibpFactsOf(rig.snapshot()).measuring, String(waitMs)).toBe(false);
      rig.advance(60_000);
      expect(failedOf(rig)).toHaveLength(1);
    }
  });

  it("NB12 failNibpNow in noCuff changes nothing: the measurement ends with NIBP Loose Cuff", () => {
    const rig = runningOn("monitor");
    rigs.push(rig);
    tap(rig, "nibp");
    expect(nibpOf(rig).phase).toBe("noCuff");
    rig.send({ type: "nibp.failNow", kind: "motion" });
    expect(nibpOf(rig).phase).toBe("noCuff");
    expect(failedOf(rig)).toEqual([]);
    rig.advance(10_000);
    expect(nibpFactsOf(rig.snapshot()).condition?.key).toBe("nibpLooseCuff");
  });

  it("D3-NBP-043 D3-NBP-044 an armed failure stays armed through a loose cuff, and the next result consumes it", () => {
    const rig = running();
    rig.send({ type: "nibp.armFailure", kind: "motion" });
    showCuff(rig, { attachments: { nibpCuff: false } });
    tap(rig, "nibp");
    rig.advance(10_000);
    expect(rig.snapshot().context.nextNibpFailure).toBe("motion");
    showCuff(rig);
    tap(rig, "nibp");
    rig.advance(27_000);
    expect(failedOf(rig)).toHaveLength(1);
    expect(measuredOf(rig)).toEqual([]);
    expect(doneTones(rig)).toBe(0);
  });
});
