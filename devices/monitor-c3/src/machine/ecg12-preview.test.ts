import { describe, expect, it } from "vitest";

import { ECG12_READY_MS } from "../ecg12/index.js";
import {
  actionsOfType,
  click,
  ecg12Of,
  ecg12Rig,
  ecg12RigWithMetronome,
  effectsOfType,
  labelsOf,
  openPreview,
  phaseOf,
  snapshotOf,
  toReady,
} from "./ecg12-rig.test-support.js";

describe("DG07 C3-L12-021 OQ-828 the preview is ready after 10 s", () => {
  it("DG07 C3-L12-021 shows Preview... at 9.999 s and Ready for D-ECG at 10 s", () => {
    const harness = ecg12Rig();
    openPreview(harness);

    harness.clock.advanceBy(ECG12_READY_MS - 1);
    expect(phaseOf(harness)).toBe("preview.filling");
    expect(labelsOf(harness)[5]).toBe("start*");

    harness.clock.advanceBy(1);
    expect(phaseOf(harness)).toBe("preview.ready");
    expect(labelsOf(harness)).toEqual([
      "amplUp",
      "amplDown",
      "-",
      "-",
      "filter",
      "start",
      "cancel",
    ]);
    expect(ECG12_READY_MS).toBe(10_000);
  });

  it("DG07 C3-L12-021 OQ-828 OQ-835 the readiness depends neither on the leads nor on the signal quality", () => {
    const patients = [
      { attachments: { ecgLeads: { set: "none" as const, off: [] } } },
      { attachments: { ecgLeads: { set: "twelveLead" as const, off: ["RA" as const] } } },
      { flags: { motion: true, ecgNoise: true } },
    ];
    for (const patient of patients) {
      const harness = ecg12Rig(patient);
      openPreview(harness);
      harness.clock.advanceBy(ECG12_READY_MS);
      expect(phaseOf(harness), JSON.stringify(patient)).toBe("preview.ready");
    }
  });

  it("DG07 C3-L12-039 OQ-832 the ready preview has no timeout", () => {
    const harness = ecg12Rig();
    toReady(harness);

    harness.clock.advanceBy(10 * 60_000);

    expect(phaseOf(harness)).toBe("preview.ready");
  });
});

describe("DG03 DG04 DG05 C3-L12-022 OQ-830 the gain", () => {
  it("DG03 C3-L12-022 Ampl+ steps x1 -> x2 and restarts the preview", () => {
    const harness = ecg12Rig();
    toReady(harness);
    harness.clock.advanceBy(500);

    click(harness, "soft1");

    expect(phaseOf(harness)).toBe("preview.filling");
    expect(ecg12Of(harness)).toMatchObject({ gain: 2, previewStartMs: harness.clock.now() });
    expect(labelsOf(harness)[5]).toBe("start*");
  });

  it("DG04 C3-L12-022 Ampl- steps x1 -> x0.5 -> x0.25, each step restarting the 10 s", () => {
    const harness = ecg12Rig();
    openPreview(harness);

    harness.clock.advanceBy(4000);
    click(harness, "soft2");
    expect(ecg12Of(harness).gain).toBe(0.5);
    harness.clock.advanceBy(ECG12_READY_MS - 1);
    expect(phaseOf(harness)).toBe("preview.filling");
    click(harness, "soft2");
    expect(ecg12Of(harness).gain).toBe(0.25);
    harness.clock.advanceBy(ECG12_READY_MS - 1);
    expect(phaseOf(harness)).toBe("preview.filling");
    harness.clock.advanceBy(1);
    expect(phaseOf(harness)).toBe("preview.ready");
  });

  it("DG03 DG04 C3-L12-022 steps x0.25 -> x0.5 -> x1 -> x2 with Ampl+", () => {
    const harness = ecg12Rig();
    openPreview(harness);
    click(harness, "soft2");
    click(harness, "soft2");
    const seen: number[] = [ecg12Of(harness).gain];

    for (let press = 0; press < 3; press += 1) {
      click(harness, "soft1");
      seen.push(ecg12Of(harness).gain);
    }

    expect(seen).toEqual([0.25, 0.5, 1, 2]);
  });

  it("DG05 C3-L12-022 OQ-830 Ampl+ at x2 and Ampl- at x0.25 have no effect and do not restart", () => {
    const harness = ecg12Rig();
    openPreview(harness);
    click(harness, "soft1");
    harness.clock.advanceBy(ECG12_READY_MS - 100);
    const state = ecg12Of(harness);

    click(harness, "soft1");
    expect(ecg12Of(harness)).toBe(state);
    harness.clock.advanceBy(100);
    expect(phaseOf(harness)).toBe("preview.ready");

    const low = ecg12Rig();
    openPreview(low);
    click(low, "soft2");
    click(low, "soft2");
    low.clock.advanceBy(ECG12_READY_MS - 100);
    const lowState = ecg12Of(low);
    click(low, "soft2");
    expect(ecg12Of(low)).toBe(lowState);
    low.clock.advanceBy(100);
    expect(phaseOf(low)).toBe("preview.ready");
  });

  it("DG03 C3-L12-022 does not change the monitoring gain (C3-ECG-010)", () => {
    const harness = ecg12Rig();
    const gain = snapshotOf(harness).context.monitoring.display.ecgGain;
    openPreview(harness);

    click(harness, "soft1");
    click(harness, "soft2");
    click(harness, "soft2");
    click(harness, "soft7");

    expect(snapshotOf(harness).context.monitoring.display.ecgGain).toBe(gain);
  });
});

describe("DG06 C3-L12-023 OQ-831 the filter", () => {
  it("DG06 C3-L12-023 Filter toggles 150 Hz -> 40 Hz -> 150 Hz and restarts the preview each time", () => {
    const harness = ecg12Rig();
    toReady(harness);

    click(harness, "soft5");
    expect(ecg12Of(harness)).toMatchObject({ lowPassHz: 40, previewStartMs: harness.clock.now() });
    expect(phaseOf(harness)).toBe("preview.filling");
    harness.clock.advanceBy(ECG12_READY_MS);

    click(harness, "soft5");
    expect(ecg12Of(harness).lowPassHz).toBe(150);
    expect(phaseOf(harness)).toBe("preview.filling");
  });

  it("DG06 C3-L12-023 keeps the gain when the filter changes", () => {
    const harness = ecg12Rig();
    openPreview(harness);
    click(harness, "soft1");

    click(harness, "soft5");

    expect(ecg12Of(harness)).toMatchObject({ gain: 2, lowPassHz: 40 });
  });
});

describe("DG08 DG09 C3-L12-016 C3-L12-026 Start", () => {
  it("DG08 C3-L12-016 the greyed Start has no effect while Preview... shows", () => {
    const harness = ecg12Rig();
    openPreview(harness);
    harness.clock.advanceBy(ECG12_READY_MS - 1);
    const state = ecg12Of(harness);
    const effects = harness.effects.length;

    click(harness, "soft6");

    expect(ecg12Of(harness)).toBe(state);
    expect(harness.effects).toHaveLength(effects);
  });

  it("DG09 C3-L12-026 OQ-838 Start saves the 10 s that end at the press and emits the effect with the start of the window", () => {
    const harness = ecg12Rig();
    toReady(harness);
    harness.clock.advanceBy(2500);
    const pressMs = harness.clock.now();

    click(harness, "soft6");

    expect(phaseOf(harness)).toBe("patientData.select");
    expect(ecg12Of(harness).windowStartMs).toBe(pressMs - 10_000);
    expect(effectsOfType(harness, "ecg12WindowSaved")).toEqual([
      { type: "ecg12WindowSaved", windowStartMs: pressMs - 10_000 },
    ]);
    expect(actionsOfType(harness, "twelveLeadAcquired")).toEqual([]);
  });

  it("DG09 C3-L12-026 the press time is the whole millisecond of the session clock", () => {
    const harness = ecg12Rig();
    toReady(harness);
    harness.clock.advanceBy(400.4);
    const pressMs = Math.round(harness.clock.now());

    click(harness, "soft6");

    expect(ecg12Of(harness).windowStartMs).toBe(pressMs - 10_000);
    expect(Number.isInteger(ecg12Of(harness).windowStartMs)).toBe(true);
  });

  it("DG09 C3-L12-026 sends nothing and stops no sweep of the monitoring channels: the curves read on", () => {
    const harness = ecg12Rig();
    toReady(harness);
    const monitoring = snapshotOf(harness).context.monitoring;

    click(harness, "soft6");

    expect(snapshotOf(harness).context.monitoring).toBe(monitoring);
  });
});

describe("DG10 C3-L12-024 Cancel", () => {
  it("DG10 C3-L12-024 closes the preview in both states, restores the monitoring softkeys and leaves no record and no action", () => {
    for (const ready of [false, true]) {
      const harness = ecg12Rig();
      if (ready) {
        toReady(harness);
      } else {
        openPreview(harness);
      }
      const monitoring = snapshotOf(harness).context.monitoring;
      const actions = harness.actions.length;

      click(harness, "soft7");

      expect(phaseOf(harness)).toBe("closed");
      expect(labelsOf(harness)).toEqual(["qrsPt", "views", "trend", "ltEcg", "ecg12", "nibp", "-"]);
      expect(snapshotOf(harness).context.monitoring).toBe(monitoring);
      expect(harness.actions).toHaveLength(actions);
      expect(effectsOfType(harness, "recordTwelveLead")).toEqual([]);
      expect(effectsOfType(harness, "ecg12WindowSaved")).toEqual([]);
    }
  });

  it("DG10 C3-L12-021 stops the readiness timer: nothing happens 10 s after the cancel, and a new preview times its own 10 s", () => {
    const harness = ecg12Rig();
    openPreview(harness);
    harness.clock.advanceBy(6000);
    click(harness, "soft7");

    harness.clock.advanceBy(4000);
    expect(phaseOf(harness)).toBe("closed");
    openPreview(harness);
    harness.clock.advanceBy(ECG12_READY_MS - 1);
    expect(phaseOf(harness)).toBe("preview.filling");
    harness.clock.advanceBy(1);
    expect(phaseOf(harness)).toBe("preview.ready");
  });

  it("DG10 C3-L12-024 the metronome that runs shows Metr. off again after the cancel, and runs on under the preview", () => {
    const harness = ecg12RigWithMetronome();
    expect(labelsOf(harness)[6]).toBe("metrOff");
    const metronome = snapshotOf(harness).context.metronome;

    openPreview(harness);
    expect(labelsOf(harness)[6]).toBe("cancel");
    harness.clock.advanceBy(3000);
    expect(snapshotOf(harness).context.metronome.mode).toBe(metronome.mode);
    click(harness, "soft7");

    expect(labelsOf(harness)[6]).toBe("metrOff");
    expect(snapshotOf(harness).context.metronome.mode).toBe(metronome.mode);
  });
});
