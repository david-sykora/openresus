import { afterEach, describe, expect, it } from "vitest";

import { nibpBlockViewOf } from "./nibp-selectors.js";
import { doneTones, measuredOf, nibpOf, showCuff } from "./nibp.test-support.js";
import { runningOn, tap } from "./ui.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";
import type { ProfilePatch } from "./ui.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device in a mode with the cuff on the patient. */
function running(
  mode: "monitor" | "manual" | "pacer" | "aed",
  patch: ProfilePatch = {},
): MachineRig {
  const rig = runningOn(mode, { therapyAccess: "direct", ...patch });
  rigs.push(rig);
  showCuff(rig);
  return rig;
}

describe("MonitorD3 NIBP in the modes", () => {
  it.each(["manual", "pacer"] as const)(
    "D3-NBP-053 D3-NBP-027 in %s the measurement works as in Monitor: the actions are sent and the tone plays, with and without the block",
    (mode) => {
      for (const monitorPara of ["nibp", "off"] as const) {
        const rig = running(mode, { monitorPara });
        tap(rig, "nibp");
        rig.advance(27_000);
        expect(measuredOf(rig), `${mode} ${monitorPara}`).toHaveLength(1);
        expect(doneTones(rig), `${mode} ${monitorPara}`).toBe(1);
        expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now()).shown).toMatchObject({
          systolic: 120,
        });
      }
    },
  );

  it("D3-NBP-010 D3-CTL-032 the nibp key is inactive in AED: no measurement, no tone, no action", () => {
    const rig = running("aed");
    tap(rig, "nibp");
    expect(nibpOf(rig).phase).toBe("idle");
    expect(rig.sound.plays.filter((play) => play.id === "tone-key")).toHaveLength(0);
    rig.advance(30_000);
    expect(measuredOf(rig)).toEqual([]);
  });

  it("NB17 D3-NBP-052 entering AED stops a running measurement without result and action, pauses the series and ends STAT", () => {
    const rig = running("monitor", { nibp: { interval: 5 } });
    tap(rig, "nibp");
    rig.advance(12_000);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(nibpOf(rig).phase).toBe("venting");
    expect(nibpOf(rig).series?.pausedAt).toBe(rig.clock.now());
    rig.advance(10 * 60_000);
    expect(measuredOf(rig)).toEqual([]);
    expect(nibpOf(rig).phase).toBe("idle");
    const stat = running("monitor");
    stat.send({ type: "nibp.stat" });
    stat.send({ type: "modeKnob.turn", position: "aed" });
    expect(nibpOf(stat).stat).toBeUndefined();
  });

  it("NB18 D3-NBP-052 leaving AED the series continues one interval after the AED entry, or at once when that time has passed", () => {
    const rig = running("monitor", { nibp: { interval: 5 } });
    tap(rig, "nibp");
    rig.advance(40_000);
    const enteredAt = rig.clock.now();
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.advance(60_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(nibpOf(rig).series).toMatchObject({
      dueAt: enteredAt + 5 * 60_000,
      pausedAt: undefined,
    });
    expect(nibpOf(rig).phase).toBe("idle");
    rig.advance(4 * 60_000 - 1);
    expect(nibpOf(rig).phase).toBe("idle");
    rig.advance(1);
    expect(nibpOf(rig).phase).toBe("starting");

    const late = running("monitor", { nibp: { interval: 5 } });
    tap(late, "nibp");
    late.advance(40_000);
    late.send({ type: "modeKnob.turn", position: "aed" });
    late.advance(10 * 60_000);
    late.send({ type: "modeKnob.turn", position: "monitor" });
    expect(nibpOf(late).phase).toBe("starting");
  });

  it("D3-NBP-052 a STAT that ended in AED does not resume on leaving AED", () => {
    const rig = running("monitor");
    rig.send({ type: "nibp.stat" });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(60_000);
    expect(nibpOf(rig).stat).toBeUndefined();
    expect(measuredOf(rig)).toEqual([]);
  });

  it("D3-NBP-015 NIBP STAT selected in AED mode does nothing", () => {
    const rig = running("aed");
    rig.send({ type: "nibp.stat" });
    expect(nibpOf(rig).phase).toBe("idle");
    expect(nibpOf(rig).stat).toBeUndefined();
  });

  it("D3-NBP-053 a mode change between Monitor and Pacer does not touch a running measurement", () => {
    const rig = running("monitor");
    tap(rig, "nibp");
    rig.advance(12_000);
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(nibpOf(rig).phase).toBe("deflating");
    rig.advance(20_000);
    expect(measuredOf(rig)).toHaveLength(1);
  });
});
