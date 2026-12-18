import { afterEach, describe, expect, it } from "vitest";

import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { startMonitored, stopMonitoringRigs, viewOf } from "./monitoring-rig.test-support.js";
import {
  NIBP_AUTO_KEY,
  NIBP_START_KEY,
  startNibpRig,
  stopNibpRigs,
  touchAt,
} from "./nibp-rig.test-support.js";

import type { MachineEffect } from "./effects.js";

afterEach(() => {
  stopNibpRigs();
  stopMonitoringRigs();
});

/** The ids of the tones that start in the effects, in order. */
function tonesIn(effects: readonly MachineEffect[]): readonly string[] {
  return effects.flatMap((effect) => (effect.type === "playTone" ? [effect.id] : []));
}

/** The middle of the HR window in screen px (B8-SCR-044). */
const HR_WINDOW = { x: 1119, y: 214 } as const;

/** One cycle of `NIBP Auto` runs every minute with the cycle time of the test (B8-NBP-070). */
const CYCLE_MIN = 1;

describe("MonitorB8 actions that make no sound (B8-SND-022)", () => {
  it("B8-SND-022 opening, navigating and closing a menu plays no tone through the events of the menu, and a touch plays only the touch tone", () => {
    const rig = startNibpRig();
    rig.send({ type: "window.open", window: "hr" });
    rig.send({ type: "panel.tab", level: "tab", id: "hrPrAlarms" });
    rig.send({ type: "panel.tab", level: "tab", id: "setup" });
    rig.send({ type: "panel.exit" });
    rig.send({ type: "window.open", window: "nibp" });
    rig.send({ type: "key.home" });
    expect(tonesIn(rig.take())).toEqual([]);
    touchAt(rig, HR_WINDOW);
    expect(rig.snapshot().context.panel).toBeDefined();
    expect(tonesIn(rig.take())).toEqual(["tone-touch"]);
  });

  it("B8-SND-022 starting a manual measurement, cancelling it and starting the cycle play only the touch tone of the key; the measurement itself is silent up to its result", () => {
    const rig = startNibpRig({ nibp: { cycleTimeMin: CYCLE_MIN } });
    touchAt(rig, NIBP_START_KEY);
    expect(tonesIn(rig.take())).toEqual(["tone-touch"]);
    rig.advance(5000);
    expect(rig.snapshot().context.nibp.phase).not.toBe("idle");
    touchAt(rig, NIBP_START_KEY);
    expect(tonesIn(rig.take())).toEqual(["tone-touch"]);
    rig.advance(30_000);
    expect(tonesIn(rig.take())).toEqual([]);
    touchAt(rig, NIBP_AUTO_KEY);
    expect(tonesIn(rig.take())).toEqual(["tone-touch"]);
    rig.advance(5000);
    expect(tonesIn(rig.take())).toEqual([]);
  });

  it("B8-SND-022 the cycle starts its next measurement by itself without a tone: the only tone of three cycles is the completed tone of each result", () => {
    const rig = startNibpRig({ nibp: { cycleTimeMin: CYCLE_MIN } });
    touchAt(rig, NIBP_AUTO_KEY);
    rig.take();
    const tones: string[] = [];
    for (let second = 0; second < 3 * 60 + 25; second += 1) {
      rig.advance(1000);
      tones.push(...tonesIn(rig.take()));
    }
    expect(tones).toEqual(["tone-nibp-done", "tone-nibp-done", "tone-nibp-done"]);
  });

  it("B8-SND-022 B8-CO2-001 a status text of a parameter window plays no tone: Calibrating and then Apnea deactivated with no signal that makes a tone", () => {
    const rig = startMonitored(
      monitoredPatient({
        attachments: {
          ecgLeads: { set: "none", off: [] },
          spo2Probe: false,
          co2Line: true,
          tempProbe: false,
        },
      }),
    );
    expect(viewOf(rig).co2.message).toBe("co2Calibrating");
    rig.advance(19_999);
    expect(viewOf(rig).co2.message).toBe("co2Calibrating");
    rig.advance(1);
    expect(viewOf(rig).co2.message).toBe("apneaDeactivated");
    rig.advance(60_000);
    expect(tonesIn(rig.effects)).toEqual([]);
  });
});
