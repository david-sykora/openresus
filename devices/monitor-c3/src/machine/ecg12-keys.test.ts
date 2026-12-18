import { describe, expect, it } from "vitest";

import { ECG12_ANALYSIS_MS } from "../ecg12/index.js";
import { KEY_HOLD_MS as HOLD_MS } from "./constants.js";
import {
  OPEN_STATES,
  click,
  ecg12Of,
  ecg12Rig,
  dialPress,
  effectsOfType,
  labelsOf,
  lineKeysOf,
  observe,
  phaseOf,
  rotate,
  send,
  snapshotOf,
  toDialog,
  toAnalysing,
  toMeasured,
} from "./ecg12-rig.test-support.js";
import { hold, press, release } from "./harness.test-support.js";
import { noticeActive } from "./notice-rig.test-support.js";
import { paletteOf } from "./selectors/palette.js";

import type { Harness } from "./harness.test-support.js";

const CLOSING_KEYS = ["monitor", "home", "back"] as const;
/** The mode keys and the mode the device is in after the key acted on a fresh monitoring device (OM05..OM07). */
const MODE_KEYS = [
  ["aed", "aed"],
  ["analyse", "aed"],
  ["manual", "manual"],
  ["charge", "manual"],
  ["pacer", "pacer"],
] as const;

describe.each(OPEN_STATES)("$name", (state) => {
  it.each(CLOSING_KEYS)(
    "DG22 C3-L12-045 C3-L12-033 OQ-833 %s closes the 12-lead ECG and restores the monitoring view; no record unless it was measured",
    (key) => {
      const harness = state.make();
      const records = effectsOfType(harness, "recordTwelveLead").length;
      if (state.phase === "patientData.edit" && key === "back") {
        click(harness, key);
        expect(phaseOf(harness)).toBe("patientData.select");
        click(harness, key);
      } else {
        click(harness, key);
      }

      expect(phaseOf(harness)).toBe("closed");
      expect(labelsOf(harness)).toEqual(["qrsPt", "views", "trend", "ltEcg", "ecg12", "nibp", "-"]);
      harness.clock.advanceBy(60_000);
      expect(phaseOf(harness)).toBe("closed");
      expect(effectsOfType(harness, "recordTwelveLead")).toHaveLength(records);
      expect(harness.actions.filter((action) => action.type === "twelveLeadAcquired")).toEqual([]);
    },
  );

  it.each(MODE_KEYS)(
    "DG23 C3-L12-046 C3-L12-033 OQ-833 OQ-834 %s closes the 12-lead ECG and then acts as in monitoring mode (mode %s)",
    (key, mode) => {
      const harness = state.make();
      const control = ecg12Rig();

      click(harness, key);
      click(control, key);
      harness.clock.advanceBy(1500);
      control.clock.advanceBy(1500);

      expect(phaseOf(harness)).toBe("closed");
      expect(snapshotOf(harness).context.mode).toBe(mode);
      expect(snapshotOf(harness).context.mode).toBe(snapshotOf(control).context.mode);
      expect(snapshotOf(harness).context.pacer.panel).toBe(snapshotOf(control).context.pacer.panel);
      expect(snapshotOf(harness).context.therapy.phase).toBe(
        snapshotOf(control).context.therapy.phase,
      );
      expect(harness.logs.map((entry) => entry.text)).toEqual(
        control.logs.map((entry) => entry.text),
      );
      expect(effectsOfType(harness, "recordTwelveLead")).toHaveLength(
        state.phase === "measured" ? 1 : 0,
      );
    },
  );

  it("DG25 C3-L12-051 OQ-834 pacer.start closes the 12-lead ECG as Cancel and shows Pacer active - D-ECG not available for 3 s", () => {
    const harness = state.make();

    send(harness, { type: "pacer.start" });

    expect(phaseOf(harness)).toBe("closed");
    expect(lineKeysOf(harness)).toEqual(["pacerActiveEcg12"]);
    harness.clock.advanceBy(2999);
    expect(lineKeysOf(harness)).toEqual(["pacerActiveEcg12"]);
    harness.clock.advanceBy(1);
    expect(lineKeysOf(harness)).toEqual([]);
  });

  it.each(["event", "alarm", "browser"] as const)(
    "C3-L12-048 MD-3 %s (short) shows the Not Implemented notice and the 12-lead ECG, its timers and its dialog are unchanged",
    (key) => {
      const harness = state.make();
      const ecg12 = ecg12Of(harness);

      click(harness, key);

      expect(noticeActive(harness)).toBe(true);
      expect(ecg12Of(harness)).toBe(ecg12);
    },
  );

  it.each(["event", "alarm", "browser", "home"] as const)(
    "C3-L12-048 C3-CTL-054 %s held 3 s shows the notice once; the 12-lead ECG stays and the release closes nothing",
    (key) => {
      const harness = state.make();
      const { dialogRow, sex, age } = ecg12Of(harness);

      hold(harness, key, HOLD_MS);

      expect(noticeActive(harness)).toBe(true);
      expect(phaseOf(harness)).toBe(state.phaseAfterHold);
      expect(ecg12Of(harness)).toMatchObject({ dialogRow, sex, age });
    },
  );

  it("C3-L12-048 C3-SCR-081 C3-CTL-054 Monitor held 3 s toggles the palette at once and the 12-lead ECG stays open", () => {
    const harness = state.make();
    const before = paletteOf(snapshotOf(harness));

    hold(harness, "monitor", HOLD_MS);

    expect(paletteOf(snapshotOf(harness))).not.toBe(before);
    expect(phaseOf(harness)).toBe(state.phaseAfterHold);
    expect(noticeActive(harness)).toBe(false);
  });

  it("C3-L12-048 OQ-833 Shock has no effect", () => {
    const harness = state.make();
    const before = observe(harness);

    press(harness, "shock");
    harness.clock.advanceBy(100);
    release(harness, "shock");

    expect(observe(harness).context).toEqual(before.context);
    expect(phaseOf(harness)).toBe(state.phase);
  });
});

describe("DG24 C3-L12-047 OQ-833 the jog dial", () => {
  it.each(OPEN_STATES.filter((state) => !state.phase.startsWith("patientData")))(
    "DG24 C3-L12-047 $name: a rotation and a press have no effect: no highlight, no context menu, no main menu",
    (state) => {
      const harness = state.make();
      const before = observe(harness);

      rotate(harness, 1, 3);
      rotate(harness, -1);
      dialPress(harness);
      dialPress(harness);

      expect(observe(harness)).toEqual(before);
    },
  );
});

describe("DG22 C3-L12-045 Back in editing", () => {
  it("DG22 DG15 C3-L12-045 Back ends the edit first and closes the 12-lead ECG with the second press; Monitor and Home close it from the editing", () => {
    for (const key of ["monitor", "home"] as const) {
      const harness = ecg12Rig();
      toDialog(harness);
      dialPress(harness);

      click(harness, key);

      expect(phaseOf(harness)).toBe("closed");
    }
    const harness = ecg12Rig();
    toDialog(harness);
    dialPress(harness);
    click(harness, "back");
    expect(phaseOf(harness)).toBe("patientData.select");
    click(harness, "back");
    expect(phaseOf(harness)).toBe("closed");
  });
});

describe("DG22 C3-L12-045 C3-CTL-054 a hold does not close the 12-lead ECG", () => {
  it.each(OPEN_STATES)(
    "DG22 C3-CTL-054 $name: Monitor held and Home held leave the 12-lead ECG open; their releases close nothing",
    (state) => {
      const harness: Harness = state.make();

      hold(harness, "monitor", HOLD_MS);
      hold(harness, "home", HOLD_MS);

      expect(phaseOf(harness)).not.toBe("closed");
    },
  );

  it("DG22 C3-L12-045 a record exists only if the measured state was reached: closing the measured state keeps its effect, closing the analysis creates none", () => {
    const measured = ecg12Rig();
    toMeasured(measured);
    click(measured, "monitor");
    expect(effectsOfType(measured, "recordTwelveLead")).toHaveLength(1);

    const analysing = ecg12Rig();
    toAnalysing(analysing);
    analysing.clock.advanceBy(ECG12_ANALYSIS_MS - 1);
    click(analysing, "monitor");
    analysing.clock.advanceBy(60_000);
    expect(effectsOfType(analysing, "recordTwelveLead")).toEqual([]);
    expect(phaseOf(analysing)).toBe("closed");
  });
});
