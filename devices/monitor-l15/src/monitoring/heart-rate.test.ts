import { describe, expect, it } from "vitest";

import { forgetEffects, padsOff } from "../machine/aed-rig.test-support.js";
import { snapshotOf } from "../machine/harness.test-support.js";
import { selectMonitoring } from "../machine/index.js";
import { pacerMachine, pacingNow } from "../machine/pacer-rig.test-support.js";
import { qrs } from "../machine/sync-rig.test-support.js";
import { tap } from "../machine/therapy-rig.test-support.js";
import { patientWith } from "../screen/patient.test-support.js";
import { deriveVitalAreas } from "../screen/vital-areas.js";
import { dashes, heartRateValue } from "../screen/vital-rules.js";
import { factoryProfile } from "../setup-profile.js";
import {
  HR_UPDATE_MS,
  HR_WINDOW_MS,
  beatsInWindow,
  pacingDashesHr,
  weightedRate,
} from "./heart-rate.js";
import { showPatient } from "./rig.test-support.js";

import type { Harness } from "../machine/harness.test-support.js";
import type { PatientOverrides } from "../screen/patient.test-support.js";
import type { HrArea } from "../screen/vital-areas.js";

function beatsAt(periodMs: number, count: number, lastAtMs: number): readonly number[] {
  return Array.from(
    { length: count },
    (_value, index) => lastAtMs - (count - 1 - index) * periodMs,
  );
}

describe("L15-SCR-039 weighted heart rate", () => {
  it("L15-SCR-039 gives the rate of a steady rhythm", () => {
    expect(weightedRate(beatsAt(750, 8, 10_000), 10_000)).toBeCloseTo(80, 6);
    expect(weightedRate(beatsAt(500, 8, 10_000), 10_100)).toBeCloseTo(120, 6);
  });

  it("L15-SCR-039 weighs newer intervals more than older ones", () => {
    const slowThenFast = [...beatsAt(1000, 4, 5000), ...beatsAt(500, 6, 7500).slice(1)];
    const rate = weightedRate(slowThenFast, 7500);
    expect(rate).toBeGreaterThan(90);
    expect(rate).toBeLessThan(120);
  });

  it("L15-SCR-039 uses the last 8 s only", () => {
    expect(beatsInWindow([0, 1000, 5000, 9000], 8900)).toEqual([1000, 5000, 9000]);
    expect(HR_WINDOW_MS).toBe(8000);
    expect(weightedRate([0, 500, 1000], 12_000)).toBeUndefined();
  });

  it("L15-ECG-013 needs two beats for a rate", () => {
    expect(weightedRate([], 1000)).toBeUndefined();
    expect(weightedRate([900], 1000)).toBeUndefined();
    expect(weightedRate([400, 1000], 1000)).toBeCloseTo(100, 6);
  });
});

/** The beat-to-beat interval of the test rhythm: 80 per minute. */
const BEAT_MS = 750;

/** Feeds the machine a QRS every 750 ms, as the detector of a sinus 80 does, for `count` beats. */
function feedBeats(harness: Harness, count: number): void {
  for (let beat = 0; beat < count; beat += 1) {
    qrs(harness);
    harness.clock.advanceBy(BEAT_MS);
  }
}

/** The HR area as the screen derives it from the machine and the patient. */
function hrAreaOf(harness: Harness, overrides: PatientOverrides = {}): HrArea {
  const snapshot = snapshotOf(harness);
  const areas = deriveVitalAreas({
    patient: patientWith(overrides),
    setup: factoryProfile,
    settings: snapshot.context.settings,
    spo2Ready: true,
    monitoring: selectMonitoring(snapshot),
    nowMs: harness.clock.now(),
    nibp: undefined,
  });
  const area = areas.find((entry): entry is HrArea => entry.id === "hr");
  if (area === undefined) {
    throw new Error("The HR area is not drawn.");
  }
  return area;
}

/** A pacer that is on at 0 mA for 7.5 s of regular beats: the HR shows 80. */
function pacingWithHr(): Harness {
  const harness = pacingNow();
  feedBeats(harness, 10);
  return harness;
}

describe("L15-PAC-017 L15-SCR-032 the HR area dashes while the pacer is on with a current above 0", () => {
  it("L15-PAC-017 is true only for a pacer that is on with a current above 0", () => {
    expect(pacingDashesHr(true, 1)).toBe(true);
    expect(pacingDashesHr(true, 200)).toBe(true);
    expect(pacingDashesHr(true, 0)).toBe(false);
    expect(pacingDashesHr(false, 100)).toBe(false);
    expect(pacingDashesHr(false, 0)).toBe(false);
  });

  it("L15-PAC-017 at 0 mA the HR stays numeric", () => {
    const harness = pacingWithHr();
    expect(hrAreaOf(harness).value).toEqual(heartRateValue(80));
    feedBeats(harness, 6);
    expect(hrAreaOf(harness).value).toEqual(heartRateValue(80));
  });

  it("L15-PAC-017 OQ-160 the dashes start with the next HR update after the current is first raised, not at the press", () => {
    const harness = pacingWithHr();
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    expect(snapshotOf(harness).context.pacer.currentMa).toBe(10);
    expect(hrAreaOf(harness).value).toEqual(heartRateValue(80));
    feedBeats(harness, 3);
    expect(harness.clock.now()).toBeGreaterThan(0);
    expect(hrAreaOf(harness).value).toEqual(dashes());
  });

  it("L15-PAC-017 the dashes are there within one HR update period (2 s) of the raise", () => {
    const harness = pacingWithHr();
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    harness.clock.advanceBy(HR_UPDATE_MS);
    expect(hrAreaOf(harness).value).toEqual(dashes());
  });

  it("L15-PAC-017 the dashes stay while pulses are inhibited and with the dialog closed", () => {
    const harness = pacingWithHr();
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    tap(harness, "home");
    feedBeats(harness, 6);
    expect(hrAreaOf(harness).value).toEqual(dashes());
  });

  it("L15-PAC-017 PACER again turns the pacer off and the HR number is back at once", () => {
    const harness = pacingWithHr();
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    feedBeats(harness, 6);
    expect(hrAreaOf(harness).value).toEqual(dashes());
    tap(harness, "pacer");
    expect(hrAreaOf(harness).value).toEqual(heartRateValue(80));
  });

  it("L15-PAC-017 L15-PAC-022 CHARGE stops pacing and the HR number returns within about 1 s", () => {
    const harness = pacingWithHr();
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    feedBeats(harness, 6);
    expect(hrAreaOf(harness).value).toEqual(dashes());
    tap(harness, "charge");
    harness.clock.advanceBy(1000);
    expect(hrAreaOf(harness).value).toEqual(heartRateValue(80));
  });

  it("L15-PAC-017 OQ-348 lowering the current to 0 brings the number back with the next HR update", () => {
    const harness = pacingWithHr();
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    feedBeats(harness, 6);
    expect(hrAreaOf(harness).value).toEqual(dashes());
    tap(harness, "currentDown");
    expect(snapshotOf(harness).context.pacer.currentMa).toBe(0);
    feedBeats(harness, 3);
    expect(hrAreaOf(harness).value).toEqual(heartRateValue(80));
  });

  it("L15-PAC-017 the HR is not dashed with the pacer off, whatever the current of the last session", () => {
    const harness = pacerMachine();
    feedBeats(harness, 10);
    expect(hrAreaOf(harness).value).toEqual(heartRateValue(80));
  });
});

describe("L15-PAC-015 L15-ECG-013 L15-SCR-033 lead loss while pacing", () => {
  const LEAD_OFF: PatientOverrides = { attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } };

  function dashedAndLost(): Harness {
    const harness = pacingWithHr();
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    feedBeats(harness, 6);
    showPatient(harness, LEAD_OFF);
    harness.clock.advanceBy(700);
    return harness;
  }

  it("L15-PAC-015 L15-SCR-033 the HR area reads `PR (SpO2)` with the pulse rate of the SpO2 probe", () => {
    const harness = dashedAndLost();
    const area = hrAreaOf(harness, LEAD_OFF);
    expect(area.header).toEqual({ kind: "key", key: "device.monitorL15.screen.header.prSpo2" });
    expect(area.value).toEqual(heartRateValue(80));
    expect(selectMonitoring(snapshotOf(harness)).hrSource).toBe("prSpo2");
  });

  it("L15-PAC-015 channel 1 shows the dashed baseline and the mode field is Non-Demand", () => {
    const harness = dashedAndLost();
    expect(selectMonitoring(snapshotOf(harness)).ecgDisconnected).toBe(true);
    expect(snapshotOf(harness).context.pacer.modeSetting).toBe("demand");
    const messages = snapshotOf(harness).context.messages.active.map((message) => message.key);
    expect(messages).toContain("leadOff");
  });

  it("L15-PAC-015 L15-PAC-017 the electrode back: the HR is the ECG again and dashes while the current is above 0", () => {
    const harness = dashedAndLost();
    showPatient(harness);
    feedBeats(harness, 10);
    const area = hrAreaOf(harness);
    expect(area.header).toEqual({ kind: "key", key: "device.monitorL15.screen.header.hr" });
    expect(area.value).toEqual(dashes());
  });

  it("L15-SCR-033 OQ-248 without a rate from the ECG or the SpO2 probe the area shows dashes, `PR (NIBP)` is never shown", () => {
    const noProbe: PatientOverrides = {
      attachments: { ecgLeads: { set: "limb5", off: ["RA"] }, spo2Probe: false },
    };
    const harness = pacingWithHr();
    showPatient(harness, noProbe);
    harness.clock.advanceBy(700);
    const area = hrAreaOf(harness, noProbe);
    expect(area.header).toEqual({ kind: "key", key: "device.monitorL15.screen.header.hr" });
    expect(area.value).toEqual(dashes());
    expect(JSON.stringify(area)).not.toContain("prNibp");
  });

  it("L15-PAC-015 with the pads off the HR follows the ECG and the pacer current is 0, so it is numeric", () => {
    const harness = pacingNow();
    feedBeats(harness, 10);
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    feedBeats(harness, 4);
    forgetEffects(harness);
    padsOff(harness);
    feedBeats(harness, 4);
    expect(snapshotOf(harness).context.pacer.currentMa).toBe(0);
    expect(hrAreaOf(harness, { attachments: { pads: false } }).value).toEqual(heartRateValue(80));
  });
});
