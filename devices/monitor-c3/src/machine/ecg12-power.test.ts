import { describe, expect, it } from "vitest";

import { ECG12_ANALYSIS_MS } from "../ecg12/index.js";
import {
  OPEN_STATES,
  click,
  ecg12Of,
  ecg12Rig,
  dialPress,
  editRow,
  effectsOfType,
  labelsOf,
  lineKeysOf,
  observe,
  phaseOf,
  profileWith,
  rotate,
  send,
  snapshotOf,
  toAnalysing,
  toDialog,
} from "./ecg12-rig.test-support.js";
import { BOOT_MS, hold, inState, press, release } from "./harness.test-support.js";
import { NOTICE, noticeActive } from "./notice-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The seven labels of the prompt `Power off?`: -, -, -, OK, -, -, Cancel. */
const OFF_LABELS = ["-", "-", "-", "ok", "-", "-", "cancel"];

function setAllBatteries(harness: Harness, levelPercent: number): void {
  for (const slot of [1, 2, 3] as const) {
    send(harness, { type: "server.setBattery", slot, levelPercent });
  }
}

describe.each(OPEN_STATES)("Power off? over the 12-lead ECG, $name", (state) => {
  function prompted(): Harness {
    const harness = state.make();
    click(harness, "on");
    return harness;
  }

  it("C3-L12-049 C3-L12-050 PW15 the prompt covers the band: Power off? with its softkeys in place of the D-ECG softkeys, and the 12-lead ECG state unchanged", () => {
    const harness = state.make();
    const ecg12 = ecg12Of(harness);

    click(harness, "on");

    expect(lineKeysOf(harness)).toEqual(["powerOff"]);
    expect(labelsOf(harness)).toEqual(OFF_LABELS);
    expect(ecg12Of(harness)).toBe(ecg12);
  });

  it("DG27 C3-L12-052 C3-PWR-029 PW18 softkey 4 switches off without a record or an action for an unfinished 12-lead ECG", () => {
    const harness = prompted();
    const records = effectsOfType(harness, "recordTwelveLead").length;
    const actions = harness.actions.length;

    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    harness.clock.advanceBy(120_000);

    expect(inState(harness, "off")).toBe(true);
    expect(effectsOfType(harness, "recordTwelveLead")).toHaveLength(records);
    expect(harness.actions.slice(actions).map((action) => action.type)).toEqual(["powerChanged"]);
    expect(ecg12Of(harness).phase).toBe("closed");
  });

  it("C3-PWR-029 PW17 softkey 7 cancels only the prompt", () => {
    const harness = prompted();
    const ecg12 = ecg12Of(harness);

    click(harness, "soft7");

    expect(lineKeysOf(harness)).toEqual([]);
    expect(ecg12Of(harness)).toBe(ecg12);
  });

  it("C3-PWR-025 PW17 the prompt ends after 10 s and the 12-lead ECG stays", () => {
    const harness = prompted();

    harness.clock.advanceBy(10_000);

    expect(lineKeysOf(harness)).toEqual([]);
    expect(phaseOf(harness)).not.toBe("closed");
  });

  it.each(["soft1", "soft2", "soft3", "soft5", "soft6"] as const)(
    "C3-PWR-023 C3-CTL-031 PW20 %s is blank under the prompt: no effect, not on the 12-lead ECG either",
    (key) => {
      const harness = prompted();
      const before = observe(harness);

      click(harness, key);

      expect(observe(harness)).toEqual(before);
    },
  );

  it("C3-L12-049 PW19 Back closes only the prompt", () => {
    const harness = prompted();
    const ecg12 = ecg12Of(harness);

    click(harness, "back");

    expect(lineKeysOf(harness)).toEqual([]);
    expect(ecg12Of(harness)).toBe(ecg12);
  });

  it("PW19 NI19 C3-CTL-054 Home closes only the prompt, starts no hold timer, and its release does not close the 12-lead ECG", () => {
    const harness = prompted();
    const ecg12 = ecg12Of(harness);

    press(harness, "home");
    expect(snapshotOf(harness).context.ui.holdPending).toEqual([]);
    harness.clock.advanceBy(100);
    release(harness, "home");

    expect(lineKeysOf(harness)).toEqual([]);
    expect(ecg12Of(harness)).toBe(ecg12);
  });

  it("DG22 PW20 Monitor closes the prompt as Cancel and, let go after a short press, the 12-lead ECG", () => {
    const harness = prompted();

    press(harness, "monitor");
    expect(lineKeysOf(harness)).toEqual([]);
    expect(phaseOf(harness)).toBe(state.phase);
    release(harness, "monitor");

    expect(phaseOf(harness)).toBe("closed");
  });

  it.each([
    ["aed", "aed"],
    ["analyse", "aed"],
    ["manual", "manual"],
    ["charge", "manual"],
    ["pacer", "pacer"],
  ] as const)(
    "DG23 PW20 %s closes the prompt as Cancel, closes the 12-lead ECG and acts once (mode %s)",
    (key, mode) => {
      const harness = prompted();

      click(harness, key);
      harness.clock.advanceBy(1500);

      expect(lineKeysOf(harness)).toEqual([]);
      expect(phaseOf(harness)).toBe("closed");
      expect(snapshotOf(harness).context.mode).toBe(mode);
    },
  );

  it("PW21 C3-PWR-029 a second On/Off press keeps the prompt and the 12-lead ECG and only starts the hold timer", () => {
    const harness = prompted();
    const ecg12 = ecg12Of(harness);

    press(harness, "on");
    harness.clock.advanceBy(100);

    expect(lineKeysOf(harness)).toEqual(["powerOff"]);
    expect(ecg12Of(harness)).toBe(ecg12);
    release(harness, "on");
  });

  it.each(["event", "alarm", "browser"] as const)(
    "C3-L12-049 C3-L12-048 NI16 PW20 %s closes the prompt as Cancel and then shows the notice over the 12-lead ECG, which stays",
    (key) => {
      const harness = prompted();
      const { sex, age } = ecg12Of(harness);

      click(harness, key);

      expect(lineKeysOf(harness)).toEqual([NOTICE]);
      expect(phaseOf(harness)).toBe(state.phase);
      expect(ecg12Of(harness)).toMatchObject({ sex, age });
    },
  );

  it("PW20 C3-L12-047 the jog dial closes the prompt as Cancel and then acts on the 12-lead ECG: in the dialog it moves the row or the value, elsewhere it does nothing", () => {
    const harness = prompted();
    const before = ecg12Of(harness);

    rotate(harness, 1);

    expect(lineKeysOf(harness)).toEqual([]);
    if (state.phase === "patientData.select") {
      expect(ecg12Of(harness).dialogRow).toBe("age");
    } else if (state.phase === "patientData.edit") {
      expect(ecg12Of(harness).sex).toBe("female");
    } else {
      expect(ecg12Of(harness)).toBe(before);
    }
  });

  it("PW20 DG12 DG14 the jog press closes the prompt and then edits or ends the edit in the dialog", () => {
    const harness = prompted();

    dialPress(harness);

    expect(lineKeysOf(harness)).toEqual([]);
    if (state.phase === "patientData.select") {
      expect(phaseOf(harness)).toBe("patientData.edit");
    } else if (state.phase === "patientData.edit") {
      expect(phaseOf(harness)).toBe("patientData.select");
    } else {
      expect(phaseOf(harness)).toBe(state.phase);
    }
  });
});

describe("C3-L12-049 the 12-lead ECG runs on under the prompt", () => {
  it("C3-L12-049 C3-L12-021 the preview that fills under the prompt is ready after its 10 s", () => {
    const harness = ecg12Rig();
    click(harness, "soft5");
    click(harness, "on");

    harness.clock.advanceBy(9999);
    expect(phaseOf(harness)).toBe("preview.filling");
    harness.clock.advanceBy(1);

    expect(phaseOf(harness)).toBe("preview.ready");
    expect(lineKeysOf(harness)).toEqual([]);
  });

  it("C3-L12-049 DG17 an analysis that ends under the prompt reaches the measured state, with its record effect, once", () => {
    const harness = ecg12Rig();
    toAnalysing(harness);
    harness.clock.advanceBy(500);
    click(harness, "on");

    harness.clock.advanceBy(ECG12_ANALYSIS_MS - 500);

    expect(phaseOf(harness)).toBe("measured");
    expect(effectsOfType(harness, "recordTwelveLead")).toHaveLength(1);
    expect(lineKeysOf(harness)).toEqual(["powerOff"]);
    click(harness, "soft7");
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

  it("C3-L12-050 the Not Implemented notice covers the band the same way: the 12-lead ECG keeps its state and its softkeys", () => {
    const harness = ecg12Rig();
    toDialog(harness);

    click(harness, "event");

    expect(noticeActive(harness)).toBe(true);
    expect(labelsOf(harness)).toEqual(["-", "-", "-", "-", "-", "ok", "-"]);
    harness.clock.advanceBy(3000);
    expect(noticeActive(harness)).toBe(false);
    expect(phaseOf(harness)).toBe("patientData.select");
  });
});

describe("OQ-578 C3-PWR-048 the power-down count", () => {
  function counting(open: (harness: Harness) => void, profile = profileWith({})): Harness {
    const harness = ecg12Rig(undefined, { setup: profile });
    open(harness);
    setAllBatteries(harness, 0);
    expect(inState(harness, { on: { prompt: "powerDown" } })).toBe(true);
    return harness;
  }

  it("OQ-578 the 12-lead ECG keeps its softkeys and its keys during the count", () => {
    const harness = counting((h) => {
      click(h, "soft5");
      h.clock.advanceBy(10_000);
    });
    expect(labelsOf(harness)).toEqual([
      "amplUp",
      "amplDown",
      "-",
      "-",
      "filter",
      "start",
      "cancel",
    ]);

    click(harness, "soft6");
    expect(phaseOf(harness)).toBe("patientData.select");
    click(harness, "soft6");
    expect(phaseOf(harness)).toBe("analysing");
    expect(lineKeysOf(harness)).toEqual(["systemPowerDown"]);
  });

  it("OQ-578 C3-PWR-048 Manual and Charge that need the access code have no effect, do not close the 12-lead ECG, and the count goes on", () => {
    const harness = counting(
      (h) => {
        click(h, "soft5");
      },
      profileWith({ access: { manualDefibCodeRequired: true } }),
    );

    click(harness, "manual");
    click(harness, "charge");
    harness.clock.advanceBy(3000);

    expect(phaseOf(harness)).toBe("preview.filling");
    expect(snapshotOf(harness).context.mode).toBe("monitoring");
    expect(inState(harness, { on: { prompt: "powerDown" } })).toBe(true);
    expect(snapshotOf(harness).context.powerDownCount).toBe(7);
  });

  it("OQ-578 DG23 Manual and Charge without a required code close the 12-lead ECG and enter manual mode", () => {
    for (const key of ["manual", "charge"] as const) {
      const harness = counting((h) => {
        click(h, "soft5");
      });

      click(harness, key);
      harness.clock.advanceBy(1500);

      expect(phaseOf(harness)).toBe("closed");
      expect(snapshotOf(harness).context.mode).toBe("manual");
    }
  });

  it("DG27 C3-PWR-048 the end of the count switches off: no record, no action for the unfinished 12-lead ECG", () => {
    const harness = counting((h) => {
      toDialog(h);
    });
    const actions = harness.actions.length;

    harness.clock.advanceBy(10_000);
    expect(inState(harness, { on: { prompt: "powerDown" } })).toBe(false);
    harness.clock.advanceBy(6000);
    harness.clock.advanceBy(120_000);

    expect(inState(harness, "off")).toBe(true);
    expect(effectsOfType(harness, "recordTwelveLead")).toEqual([]);
    expect(harness.actions.slice(actions).filter((a) => a.type === "twelveLeadAcquired")).toEqual(
      [],
    );
  });
});

describe("PW34 PW38 C3-PWR-085 the access code with the 12-lead ECG", () => {
  const REQUIRED = profileWith({
    access: { manualDefibCodeRequired: true, manualDefibCode: "0278" },
  });

  it.each([
    ["manual", "soft7"],
    ["charge", "back"],
  ] as const)(
    "DG23 PW34 PW38 %s closes the 12-lead ECG first and opens the code prompt in monitoring mode; %s cancels it and the 12-lead ECG stays closed",
    (key, cancel) => {
      const harness = ecg12Rig(undefined, { setup: REQUIRED });
      toDialog(harness);

      click(harness, key);

      expect(phaseOf(harness)).toBe("closed");
      expect(lineKeysOf(harness)).toEqual(["enterCode"]);
      expect(snapshotOf(harness).context.mode).toBe("monitoring");

      click(harness, cancel);

      expect(lineKeysOf(harness)).toEqual([]);
      expect(phaseOf(harness)).toBe("closed");
      expect(snapshotOf(harness).context.mode).toBe("monitoring");
      expect(labelsOf(harness)).toEqual(["qrsPt", "views", "trend", "ltEcg", "ecg12", "nibp", "-"]);
    },
  );

  it("PW40 the keys of the code prompt are not taken by an open 12-lead ECG: it cannot be open under it", () => {
    const harness = ecg12Rig(undefined, { setup: REQUIRED });
    click(harness, "manual");

    click(harness, "soft5");

    expect(phaseOf(harness)).toBe("closed");
    expect(lineKeysOf(harness)).toEqual(["enterCode"]);
  });
});

describe("DG26 DG27 C3-L12-052 MD-10 switch-off and switch-on", () => {
  it("DG27 C3-L12-052 C3-PWR-014 the 8 s hold of On/Off ends the 12-lead ECG without a record and without an action", () => {
    const harness = ecg12Rig();
    toDialog(harness);
    const actions = harness.actions.length;

    hold(harness, "on", 8000);
    harness.clock.advanceBy(120_000);

    expect(inState(harness, "off")).toBe(true);
    expect(effectsOfType(harness, "recordTwelveLead")).toEqual([]);
    expect(harness.actions.slice(actions).map((action) => action.type)).toEqual(["powerChanged"]);
  });

  it("DG26 C3-L12-052 C3-L12-030 a switch-on starts with the 12-lead ECG closed and both values of the dialog unset", () => {
    const harness = ecg12Rig();
    toDialog(harness);
    editRow(harness, 1, 2);
    dialPress(harness);
    click(harness, "soft6");
    harness.clock.advanceBy(ECG12_ANALYSIS_MS);
    expect(ecg12Of(harness)).toMatchObject({ lastSex: "female", phase: "measured" });

    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    click(harness, "on");
    harness.clock.advanceBy(BOOT_MS);

    expect(phaseOf(harness)).toBe("closed");
    expect(ecg12Of(harness)).toMatchObject({ lastSex: undefined, lastAge: undefined });
    toDialog(harness);
    expect(ecg12Of(harness)).toMatchObject({ sex: undefined, age: undefined });
  });
});
