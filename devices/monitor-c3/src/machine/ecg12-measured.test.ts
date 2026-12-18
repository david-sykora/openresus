import { describe, expect, it } from "vitest";

import { ECG12_READY_MS } from "../ecg12/index.js";
import {
  actionsOfType,
  click,
  ecg12Of,
  ecg12Rig,
  effectsOfType,
  lineKeysOf,
  phaseOf,
  snapshotOf,
  toMeasured,
} from "./ecg12-rig.test-support.js";
import { NOTICE, noticeActive } from "./notice-rig.test-support.js";

describe("DG18 C3-L12-040 C3-L12-041 Print", () => {
  it("DG18 C3-L12-040 asks the host to open the view with the report id and stays in the measured state", () => {
    const harness = ecg12Rig();
    toMeasured(harness);
    const { reportId } = ecg12Of(harness);

    click(harness, "soft5");

    expect(effectsOfType(harness, "openTwelveLeadView")).toEqual([
      { type: "openTwelveLeadView", reportId },
    ]);
    expect(phaseOf(harness)).toBe("measured");
  });

  it("DG18 C3-L12-040 every further press asks again", () => {
    const harness = ecg12Rig();
    toMeasured(harness);

    click(harness, "soft5");
    click(harness, "soft5");
    click(harness, "soft5");

    expect(effectsOfType(harness, "openTwelveLeadView")).toHaveLength(3);
  });

  it("DG18 C3-L12-040 C3-L12-041 C3-L12-053 sends no action, writes no log entry, plays no tone and shows no text", () => {
    const harness = ecg12Rig();
    toMeasured(harness);
    const effects = harness.effects.length;
    const actions = harness.actions.length;

    click(harness, "soft5");

    expect(harness.actions).toHaveLength(actions);
    expect(harness.logs).toEqual([]);
    expect(harness.effects.slice(effects).map((effect) => effect.type)).toEqual([
      "openTwelveLeadView",
    ]);
    expect(lineKeysOf(harness)).toEqual([]);
  });
});

describe("DG19 C3-L12-036 Config. and 22-lead", () => {
  it.each([
    ["Config.", "soft1"],
    ["22-lead (greyed)", "soft6"],
  ] as const)(
    "DG19 C3-L12-036 MD-3 %s shows the Not Implemented notice and the measured state is unchanged",
    (_name, key) => {
      const harness = ecg12Rig();
      toMeasured(harness);
      const state = ecg12Of(harness);
      const effects = harness.effects.length;

      click(harness, key);

      expect(noticeActive(harness)).toBe(true);
      expect(lineKeysOf(harness)).toEqual([NOTICE]);
      expect(ecg12Of(harness)).toBe(state);
      expect(harness.effects).toHaveLength(effects);
      expect(actionsOfType(harness, "twelveLeadAcquired")).toEqual([]);
    },
  );

  it("DG19 C3-OPT-001 the notice stays 3.0 s: at 2.999 s it is shown, at 3 s it is gone, and the 12-lead ECG is as before", () => {
    const harness = ecg12Rig();
    toMeasured(harness);
    click(harness, "soft1");

    harness.clock.advanceBy(2999);
    expect(noticeActive(harness)).toBe(true);
    harness.clock.advanceBy(1);

    expect(noticeActive(harness)).toBe(false);
    expect(phaseOf(harness)).toBe("measured");
  });

  it("DG19 NI16 the notice never consumes an input: Print works under it", () => {
    const harness = ecg12Rig();
    toMeasured(harness);
    click(harness, "soft1");

    click(harness, "soft5");

    expect(effectsOfType(harness, "openTwelveLeadView")).toHaveLength(1);
    expect(noticeActive(harness)).toBe(true);
  });
});

describe("DG20 C3-L12-037 OQ-839 Cont.", () => {
  it("DG20 C3-L12-037 starts a new preview at x1 and 150 Hz, even after the gain and the filter were changed before", () => {
    const harness = ecg12Rig();
    click(harness, "soft5");
    click(harness, "soft1");
    click(harness, "soft5");
    expect(ecg12Of(harness)).toMatchObject({ gain: 2, lowPassHz: 40 });
    harness.clock.advanceBy(ECG12_READY_MS);
    click(harness, "soft6");
    click(harness, "soft6");
    harness.clock.advanceBy(2500);
    harness.clock.advanceBy(777);

    click(harness, "soft3");

    expect(phaseOf(harness)).toBe("preview.filling");
    expect(ecg12Of(harness)).toMatchObject({
      gain: 1,
      lowPassHz: 150,
      previewStartMs: harness.clock.now(),
      windowStartMs: undefined,
    });
    expect(snapshotOf(harness).context.ecg12.reportId).toBeUndefined();
  });

  it("DG20 C3-L12-037 the new preview is ready after 9.999 / 10 s and the old record effects are not repeated", () => {
    const harness = ecg12Rig();
    toMeasured(harness);
    click(harness, "soft3");

    harness.clock.advanceBy(ECG12_READY_MS - 1);
    expect(phaseOf(harness)).toBe("preview.filling");
    harness.clock.advanceBy(1);

    expect(phaseOf(harness)).toBe("preview.ready");
    expect(effectsOfType(harness, "recordTwelveLead")).toHaveLength(1);
  });
});

describe("DG21 C3-L12-038 Cancel in the measured state", () => {
  it("DG21 C3-L12-038 closes the 12-lead ECG, restores the monitoring view and sends nothing more", () => {
    const harness = ecg12Rig();
    toMeasured(harness);
    const effects = harness.effects.length;

    click(harness, "soft7");

    expect(phaseOf(harness)).toBe("closed");
    expect(harness.effects).toHaveLength(effects);
    expect(snapshotOf(harness).context.ecg12.lastSex).toBeUndefined();
  });
});
