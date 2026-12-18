import { describe, expect, it } from "vitest";

import { aedRig, phaseOf, NOT_SHOCKABLE } from "./aed-rig.test-support.js";
import { actionsOfType, tapKey } from "./manual-rig.test-support.js";

/** The beats played so far. */
function beats(rig: ReturnType<typeof aedRig>): number {
  return rig.log.filter((line) => line === "playMetronome").length;
}

describe("MonitorD3 AED CPR status and the metronome", () => {
  it("D3-AED-081 D3-AED-084 the metronome of the CPR status starts 3.0 s after its start with a beat at once and then 110 per minute (545 ms)", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    tapKey(rig, "soft1");
    rig.advance(2999);
    expect(beats(rig)).toBe(0);
    rig.advance(1);
    expect(beats(rig)).toBe(1);
    rig.advance(544);
    expect(beats(rig)).toBe(1);
    rig.advance(1);
    expect(beats(rig)).toBe(2);
    rig.advance(545 * 10);
    expect(beats(rig)).toBe(12);
  });

  it("D3-AED-081 D3-CPR-001 the metronome runs only with cpr.metronome on: with it off the CPR status runs without one and sends nothing", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE, cpr: { metronome: false } });
    tapKey(rig, "soft1");
    rig.advance(30_000);
    expect(actionsOfType(rig, "cprMetronome")).toEqual([]);
    expect(beats(rig)).toBe(0);
    expect(phaseOf(rig)).toBe("cpr");
  });

  it("D3-AED-082 the cprMetronome of the start carries the CPR mode of the category: 30:2 or 15:2, or continuous: true for compressions only; patient adult or child", () => {
    const ratio = aedRig({ patient: NOT_SHOCKABLE, cpr: { modeAdu: "30:2" } });
    tapKey(ratio, "soft1");
    ratio.advance(3000);
    expect(actionsOfType(ratio, "cprMetronome")).toMatchObject([
      { on: true, ratio: "30:2", patient: "adult" },
    ]);
    const continuous = aedRig({ patient: NOT_SHOCKABLE, cpr: { modeAdu: "compressionOnly" } });
    tapKey(continuous, "soft1");
    continuous.advance(3000);
    const [report] = actionsOfType(continuous, "cprMetronome");
    expect(report).toMatchObject({ on: true, continuous: true, patient: "adult" });
    expect(report).not.toHaveProperty("ratio");
    const child = aedRig({
      patient: NOT_SHOCKABLE,
      general: { patientCategory: "pediatric" },
      cpr: { modePed: "15:2" },
    });
    tapKey(child, "soft1");
    child.advance(3000);
    expect(actionsOfType(child, "cprMetronome")).toMatchObject([
      { on: true, ratio: "15:2", patient: "child" },
    ]);
  });

  it("D3-AED-083 a CPR status that ends before the metronome started sends nothing: Pause for CPR, then Resume Analyzing within 3 s; the end of a 30 s status with the metronome gives on and off once", () => {
    const quick = aedRig({ patient: NOT_SHOCKABLE });
    tapKey(quick, "soft1");
    quick.advance(1000);
    tapKey(quick, "soft1");
    expect(actionsOfType(quick, "cprMetronome")).toEqual([]);
    const full = aedRig({ patient: NOT_SHOCKABLE, aed: { cprTimeS: 30 } });
    tapKey(full, "soft1");
    full.advance(30_000);
    expect(actionsOfType(full, "cprMetronome")).toMatchObject([{ on: true }, { on: false }]);
  });

  it("D3-AED-081 the metronome of a second CPR status starts again 3.0 s after its own start", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE, aed: { cprTimeS: 30 } });
    tapKey(rig, "soft1");
    rig.advance(30_000 + 6000 + 2000);
    expect(phaseOf(rig)).toBe("cpr");
    rig.advance(3000);
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([
      { on: true },
      { on: false },
      { on: true },
    ]);
  });
});
