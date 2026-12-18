import { describe, expect, it } from "vitest";

import {
  NO_ECG_CABLE,
  changePatient,
  click,
  detents,
  giveHr,
  instructionOf,
  jogSymbolOf,
  labelsOf,
  logLines,
  pacerModeRig,
  pacerOf,
  pacingPayloads,
  pulseTimes,
  send,
  setIntensity,
  snapshotOf,
} from "./pacer-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The mode selection is open. */
function modeSelect(harness: Harness): void {
  click(harness, "soft4");
}

/** FIX is chosen. */
function chooseFix(harness: Harness): void {
  modeSelect(harness);
  click(harness, "soft3");
}

/** OVERDRIVE is chosen after the HR was shown. */
function chooseOverdrive(harness: Harness): void {
  modeSelect(harness);
  click(harness, "soft5");
}

/** A way to close the mode selection, or to answer the FIX info. */
type Act = (harness: Harness) => void;

const CLOSINGS: readonly (readonly [string, Act])[] = [
  [
    "Back",
    (harness): void => {
      click(harness, "back");
    },
  ],
  [
    "a short press of Home",
    (harness): void => {
      click(harness, "home");
    },
  ],
  [
    "10 s without a press",
    (harness): void => {
      harness.clock.advanceBy(10_000);
    },
  ],
];

const ANSWERS: readonly Act[] = [
  (harness): void => {
    click(harness, "soft3");
  },
  (harness): void => {
    click(harness, "soft5");
  },
  (harness): void => {
    harness.clock.advanceBy(10_000);
  },
];

describe("the mode selection", () => {
  it("C3-PAC-029 PA16 softkey 4 Mode opens the mode selection: Select mode, FIX, DEMAND and OVR, the current mode and an unavailable OVR greyed", () => {
    const harness = pacerModeRig();
    modeSelect(harness);
    expect(pacerOf(harness).panel).toBe("modeSelect");
    expect(instructionOf(harness)).toBe("selectMode");
    expect(jogSymbolOf(harness)).toBe(false);
    expect(labelsOf(harness)).toEqual(["-", "-", "fix", "demand*", "ovr*", "-", "-"]);
  });

  it("C3-PAC-029 C3-PAC-033 OVR is not greyed in DEMAND with a valid lead II and a numeric HR", () => {
    const harness = pacerModeRig();
    giveHr(harness, 100);
    modeSelect(harness);
    expect(labelsOf(harness)).toEqual(["-", "-", "fix", "demand*", "ovr", "-", "-"]);
  });

  it("C3-PAC-029 PA16 the mode selection opens from a value selection, which ends first and is logged", () => {
    const harness = pacerModeRig();
    click(harness, "soft5");
    detents(harness, 1);
    modeSelect(harness);
    expect(pacerOf(harness).panel).toBe("modeSelect");
    expect(logLines(harness)).toContain("Pacer frequency 75/min selected");
  });

  it.each(CLOSINGS)(
    "C3-PAC-029 PA50 OQ-722 %s closes the mode selection unchanged",
    (_name, close) => {
      const harness = pacerModeRig();
      modeSelect(harness);
      close(harness);
      expect(pacerOf(harness)).toMatchObject({ panel: "basic", mode: "demand" });
    },
  );

  it("C3-PAC-029 OQ-722 pacing continues while the mode selection is open", () => {
    const harness = pacerModeRig();
    setIntensity(harness, 10);
    modeSelect(harness);
    harness.clock.advanceBy(5000);
    expect(pulseTimes(harness).length).toBeGreaterThanOrEqual(3);
    expect(pacerOf(harness).therapy).toBe("running");
  });

  it("C3-PAC-093 the jog dial has no effect during the mode selection", () => {
    const harness = pacerModeRig();
    modeSelect(harness);
    detents(harness, 1, 3);
    send(harness, { type: "dial.press" });
    expect(pacerOf(harness).panel).toBe("modeSelect");
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
  });

  it("C3-PAC-029 the label of the current mode and the other softkeys without a label have no effect", () => {
    const harness = pacerModeRig();
    modeSelect(harness);
    click(harness, "soft4");
    click(harness, "soft5");
    click(harness, "soft6");
    click(harness, "soft7");
    expect(pacerOf(harness)).toMatchObject({ panel: "modeSelect", mode: "demand" });
    expect(logLines(harness)).not.toContain("Pacer mode DEMAND selected");
  });
});

describe("FIX and DEMAND", () => {
  it("C3-PAC-030 C3-PAC-035 PA17 FIX sets the mode, shows the basic panel again and logs Pacer mode FIX selected", () => {
    const harness = pacerModeRig();
    chooseFix(harness);
    expect(pacerOf(harness)).toMatchObject({ mode: "fix", panel: "basic", frequency: 70 });
    expect(logLines(harness).at(-1)).toBe("Pacer mode FIX selected");
    modeSelect(harness);
    expect(labelsOf(harness)).toEqual(["-", "-", "fix*", "demand", "ovr*", "-", "-"]);
  });

  it("C3-PAC-031 C3-PAC-035 PA18 DEMAND from FIX with a valid lead II sets the mode and logs it", () => {
    const harness = pacerModeRig();
    chooseFix(harness);
    modeSelect(harness);
    click(harness, "soft4");
    expect(pacerOf(harness)).toMatchObject({ mode: "demand", panel: "basic" });
    expect(logLines(harness).slice(-2)).toEqual([
      "Pacer mode FIX selected",
      "Pacer mode DEMAND selected",
    ]);
  });

  it("C3-PAC-098 C3-PAC-096 PA17 PA18 a mode change while the pacer is active is reported as nonDemand or demand, without overdrive; while inactive it is not reported", () => {
    const harness = pacerModeRig();
    chooseFix(harness);
    expect(pacingPayloads(harness)).toEqual([]);
    setIntensity(harness, 10);
    modeSelect(harness);
    click(harness, "soft4");
    expect(pacingPayloads(harness).map((payload) => [payload.mode, payload.overdrive])).toEqual([
      ["nonDemand", false],
      ["demand", false],
    ]);
  });

  it("C3-PAC-085 PA19 PA51 DEMAND chosen in FIX without a valid lead II is not set: Switch pacer to FIX mode? opens as information and every answer keeps FIX", () => {
    for (const close of ANSWERS) {
      const harness = pacerModeRig(NO_ECG_CABLE);
      chooseFix(harness);
      modeSelect(harness);
      click(harness, "soft4");
      expect(pacerOf(harness)).toMatchObject({ mode: "fix", prompt: { kind: "fixInfo" } });
      expect(instructionOf(harness)).toBe("switchPacerFix");
      expect(labelsOf(harness)).toEqual(["-", "-", "yes", "-", "no", "-", "-"]);
      close(harness);
      expect(pacerOf(harness)).toMatchObject({ mode: "fix", prompt: undefined, panel: "basic" });
    }
  });

  it("C3-PAC-085 PA51 the FIX info closes with the pulses going on when the pacer is active", () => {
    const harness = pacerModeRig(NO_ECG_CABLE);
    chooseFix(harness);
    setIntensity(harness, 10);
    modeSelect(harness);
    click(harness, "soft4");
    harness.clock.advanceBy(10_000);
    expect(pacerOf(harness)).toMatchObject({ prompt: undefined, therapy: "running", mode: "fix" });
    expect(pulseTimes(harness).length).toBeGreaterThan(5);
  });
});

describe("OVERDRIVE", () => {
  it("C3-PAC-033 PA20 OVR in DEMAND sets the frequency to the HR minus 10 /min rounded down to a multiple of 5 and shows (OVERDRIVE)", () => {
    const harness = pacerModeRig();
    giveHr(harness, 100);
    chooseOverdrive(harness);
    expect(pacerOf(harness)).toMatchObject({ mode: "overdrive", frequency: 90, panel: "basic" });
    expect(logLines(harness).at(-1)).toBe("Pacer mode OVERDRIVE selected");
  });

  it("C3-PAC-033 OVR is not available without a numeric HR, without a valid lead II or in FIX", () => {
    const noHr = pacerModeRig();
    chooseOverdrive(noHr);
    expect(pacerOf(noHr)).toMatchObject({ mode: "demand", panel: "modeSelect" });
    const noLeadII = pacerModeRig();
    giveHr(noLeadII, 100);
    changePatient(noLeadII, NO_ECG_CABLE);
    chooseOverdrive(noLeadII);
    expect(pacerOf(noLeadII)).toMatchObject({ mode: "demand", panel: "modeSelect" });
    const fix = pacerModeRig();
    giveHr(fix, 100);
    chooseFix(fix);
    chooseOverdrive(fix);
    expect(pacerOf(fix)).toMatchObject({ mode: "fix", panel: "modeSelect" });
  });

  it("C3-PAC-098 PA20 OVERDRIVE is reported as demand with overdrive set", () => {
    const harness = pacerModeRig();
    giveHr(harness, 100);
    setIntensity(harness, 10);
    chooseOverdrive(harness);
    expect(pacingPayloads(harness).at(-1)).toEqual({
      on: true,
      rateBpm: 90,
      currentMa: 10,
      mode: "demand",
      paused: false,
      overdrive: true,
    });
  });

  it("C3-PAC-034 OQ-724 OVERDRIVE is device side only: the device raises neither the frequency nor the intensity by itself", () => {
    const harness = pacerModeRig();
    giveHr(harness, 100);
    setIntensity(harness, 60);
    chooseOverdrive(harness);
    const reports = pacingPayloads(harness).length;
    for (let beat = 0; beat < 30; beat += 1) {
      harness.clock.advanceBy(600);
      send(harness, { type: "patient.qrs", at: harness.clock.now() });
    }
    harness.clock.advanceBy(60_000);
    expect(pacerOf(harness)).toMatchObject({ frequency: 90, intensityMa: 60, mode: "overdrive" });
    expect(pacingPayloads(harness)).toHaveLength(reports);
  });

  it.each([
    ["FIX", 3, 163, "fix", 150],
    ["DEMAND", 4, 163, "demand", 150],
    ["DEMAND", 4, 133, "demand", 130],
    ["FIX", 3, 150, "fix", 150],
  ])(
    "C3-PAC-084 OQ-724 %s ends OVERDRIVE at %i /min: the frequency becomes the next lower allowed value",
    (_name, softkey, frequency, mode, expected) => {
      const harness = pacerModeRig();
      giveHr(harness, 150);
      chooseOverdrive(harness);
      click(harness, "soft5");
      detents(harness, frequency > 140 ? 1 : -1, Math.abs(frequency - 140));
      click(harness, "soft7");
      expect(pacerOf(harness).frequency).toBe(frequency);
      modeSelect(harness);
      click(harness, softkey === 3 ? "soft3" : "soft4");
      expect(pacerOf(harness)).toMatchObject({ mode, frequency: expected });
    },
  );

  it("C3-PAC-084 OVERDRIVE ends without a numeric HR when DEMAND is chosen: the pacer is in a demand mode already (OQ-808)", () => {
    const harness = pacerModeRig();
    giveHr(harness, 100);
    chooseOverdrive(harness);
    changePatient(harness, NO_ECG_CABLE);
    modeSelect(harness);
    click(harness, "soft4");
    expect(pacerOf(harness)).toMatchObject({ mode: "demand", frequency: 90 });
  });
});
