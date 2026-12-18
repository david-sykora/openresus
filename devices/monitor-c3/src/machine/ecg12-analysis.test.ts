import { describe, expect, it } from "vitest";

import { recordIdFrom } from "@openresus/device-sdk/twelve-lead";
import { createSeededRng } from "@openresus/kernel";
import { ReportIdSchema } from "@openresus/protocol";

import { ECG12_ANALYSIS_MS, ECG12_RNG_LABEL } from "../ecg12/index.js";
import {
  actionsOfType,
  click,
  ecg12Of,
  ecg12Rig,
  editRow,
  effectsOfType,
  labelsOf,
  phaseOf,
  snapshotOf,
  toAnalysing,
  toDialog,
  toMeasured,
} from "./ecg12-rig.test-support.js";
import { DEVICE_SEED, hold } from "./harness.test-support.js";
import { ecg12DisplayOf } from "./selectors/ecg12.js";

describe("DG16 DG17 C3-L12-031 C3-L12-032 the analysis takes 2.5 s", () => {
  it("DG17 C3-L12-031 is still the analysis at 2.499 s and the measured state at 2.5 s", () => {
    const harness = ecg12Rig();
    toAnalysing(harness);

    harness.clock.advanceBy(ECG12_ANALYSIS_MS - 1);
    expect(phaseOf(harness)).toBe("analysing");
    expect(effectsOfType(harness, "recordTwelveLead")).toEqual([]);

    harness.clock.advanceBy(1);
    expect(phaseOf(harness)).toBe("measured");
    expect(effectsOfType(harness, "recordTwelveLead")).toHaveLength(1);
    expect(ECG12_ANALYSIS_MS).toBe(2500);
  });

  it("DG17 C3-L12-031 the analysis shows no centre text and all softkeys are empty; the measured state shows D-ECG measured", () => {
    const harness = ecg12Rig();
    toAnalysing(harness);
    const analysing = ecg12DisplayOf(snapshotOf(harness), harness.clock.now());
    harness.clock.advanceBy(ECG12_ANALYSIS_MS);
    const measured = ecg12DisplayOf(snapshotOf(harness), harness.clock.now());

    expect(analysing).toMatchObject({ state: "analysing", centreTextKey: undefined });
    expect(analysing.softkeys.every((label) => label.kind === "blank")).toBe(true);
    expect(measured).toMatchObject({
      state: "measured",
      centreTextKey: "device.monitorC3.msg.ecg12Measured",
    });
    expect(labelsOf(harness)).toEqual([
      "config",
      "-",
      "cont",
      "send",
      "print",
      "lead22*",
      "cancel",
    ]);
  });

  it("DG17 C3-L12-032 C3-L12-043 emits recordTwelveLead once with the report id, the end of the analysis and the values of the dialog", () => {
    const harness = ecg12Rig();
    toDialog(harness);
    editRow(harness, 1, 2);
    harness.clock.advanceBy(300);
    click(harness, "soft6");
    harness.clock.advanceBy(ECG12_ANALYSIS_MS);

    const [effect] = effectsOfType(harness, "recordTwelveLead");

    expect(effectsOfType(harness, "recordTwelveLead")).toHaveLength(1);
    expect(effect).toEqual({
      type: "recordTwelveLead",
      reportId: ecg12Of(harness).reportId,
      at: Math.round(harness.clock.now()),
      ageYears: 50,
      ageDefaulted: true,
      sex: "female",
      sexDefaulted: false,
    });
    expect(ReportIdSchema.safeParse(effect?.reportId).success).toBe(true);
  });

  it("DG17 C3-L12-032 the report id is the first id of the fork ecg12 of the device Rng, and the next 12-lead ECG draws the next one", () => {
    const harness = ecg12Rig();
    const rng = createSeededRng(DEVICE_SEED).fork(ECG12_RNG_LABEL);
    const first = recordIdFrom(rng);
    const second = recordIdFrom(rng);

    toMeasured(harness);
    const firstId = ecg12Of(harness).reportId;
    click(harness, "soft3");
    harness.clock.advanceBy(10_000);
    click(harness, "soft6");
    click(harness, "soft6");
    harness.clock.advanceBy(ECG12_ANALYSIS_MS);

    expect(firstId).toBe(first);
    expect(ecg12Of(harness).reportId).toBe(second);
    expect(second).not.toBe(first);
  });

  it("DG17 C3-L12-032 the ids go on after a switch-off, so a record of an earlier mission never repeats", () => {
    const harness = ecg12Rig();
    toMeasured(harness);
    const first = ecg12Of(harness).reportId;
    hold(harness, "on", 8000);
    click(harness, "on");
    harness.clock.advanceBy(21_100);

    click(harness, "soft5");
    harness.clock.advanceBy(10_000);
    click(harness, "soft6");
    click(harness, "soft6");
    harness.clock.advanceBy(ECG12_ANALYSIS_MS);

    expect(ecg12Of(harness).reportId).not.toBe(first);
    expect(ecg12Of(harness).reportId).toBeDefined();
  });

  it("DG17 C3-L12-032 C3-L12-043 C3-L12-053 sends no action itself (the runtime sends it with the window), writes no log entry and plays no tone", () => {
    const harness = ecg12Rig();
    const tones = harness.effects.length;
    toMeasured(harness);

    expect(actionsOfType(harness, "twelveLeadAcquired")).toEqual([]);
    expect(harness.logs).toEqual([]);
    expect(harness.effects.slice(tones).filter((effect) => effect.type === "playTone")).toEqual([]);
  });

  it("DG17 C3-L12-034 each completed 12-lead ECG gives one effect: Cont. keeps the earlier records and a second 12-lead ECG adds one", () => {
    const harness = ecg12Rig();
    toMeasured(harness);
    click(harness, "soft3");
    expect(effectsOfType(harness, "recordTwelveLead")).toHaveLength(1);
    harness.clock.advanceBy(10_000);
    click(harness, "soft6");
    click(harness, "soft6");
    harness.clock.advanceBy(ECG12_ANALYSIS_MS);

    expect(effectsOfType(harness, "recordTwelveLead")).toHaveLength(2);
  });

  it("DG17 C3-L12-039 OQ-832 the measured state has no timeout", () => {
    const harness = ecg12Rig();
    toMeasured(harness);

    harness.clock.advanceBy(10 * 60_000);

    expect(phaseOf(harness)).toBe("measured");
  });
});
