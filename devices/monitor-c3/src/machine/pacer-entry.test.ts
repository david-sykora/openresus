import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";

import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { hold, powerOn, startMachine } from "./harness.test-support.js";
import {
  applyMode,
  metronomeOf,
  metronomeRig,
  sentPatterns,
} from "./metronome-rig.test-support.js";
import {
  click,
  detents,
  instructionOf,
  jogSymbolOf,
  labelsOf,
  logLines,
  pacerModeRig,
  pacerOf,
  pacerRig,
  pacingActions,
  profileWith,
  send,
  snapshotOf,
} from "./pacer-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

const BASIC_LABELS = ["-", "-", "intens", "mode", "freq", "-", "-"];

function modeOf(harness: Harness): string {
  return snapshotOf(harness).context.mode;
}

describe("entering pacer mode", () => {
  it("C3-PAC-001 PA01 the Pacer key in monitoring mode shows the pacer panel with the placement picture, DEMAND, 0 mA and 70/min, and sends nothing", () => {
    const harness = pacerRig();
    click(harness, "pacer");
    expect(modeOf(harness)).toBe("pacer");
    expect(pacerOf(harness)).toMatchObject({
      panel: "placement",
      placementShown: true,
      mode: "demand",
      intensityMa: 0,
      frequency: 70,
      therapy: "inactive",
    });
    expect(instructionOf(harness)).toBe("recommendedPlacement");
    expect(labelsOf(harness)).toEqual(["-", "-", "-", "ok", "-", "-", "-"]);
    expect(pacingActions(harness)).toEqual([]);
  });

  it("C3-PAC-002 C3-PAC-079 PA54 every switch-on starts DEMAND, 0 mA, 70/min and the picture again, whatever the last mission did", () => {
    const harness = pacerModeRig();
    click(harness, "soft5");
    detents(harness, 1, 6);
    click(harness, "soft7");
    click(harness, "soft4");
    click(harness, "soft3");
    expect(pacerOf(harness)).toMatchObject({ frequency: 100, mode: "fix" });
    hold(harness, "on", 8000);
    expect(snapshotOf(harness).matches("off")).toBe(true);
    powerOn(harness);
    expect(pacerOf(harness)).toMatchObject({
      mode: "demand",
      intensityMa: 0,
      frequency: 70,
      placementShown: false,
      panel: "hidden",
      therapy: "inactive",
    });
    click(harness, "pacer");
    expect(pacerOf(harness).panel).toBe("placement");
  });

  it("C3-PAC-003 PA03 only OK closes the picture, which has no timeout, and the later entries of the power cycle show none", () => {
    const harness = pacerRig();
    click(harness, "pacer");
    harness.clock.advanceBy(600_000);
    expect(pacerOf(harness).panel).toBe("placement");
    for (const key of ["soft3", "soft5", "soft6", "soft7", "back", "shock"] as const) {
      click(harness, key);
    }
    expect(pacerOf(harness).panel).toBe("placement");
    click(harness, "soft4");
    expect(pacerOf(harness).panel).toBe("basic");
    expect(instructionOf(harness)).toBe("selectIntensityFrequency");
    expect(labelsOf(harness)).toEqual(BASIC_LABELS);
    click(harness, "monitor");
    click(harness, "pacer");
    expect(pacerOf(harness).panel).toBe("basic");
  });

  it("C3-PAC-003 PA49 the Pacer and the Monitor key leave the picture; it counts as shown", () => {
    const viaPacer = pacerRig();
    click(viaPacer, "pacer");
    click(viaPacer, "pacer");
    expect(modeOf(viaPacer)).toBe("monitoring");
    expect(pacerOf(viaPacer)).toMatchObject({ panel: "hidden", placementShown: true });
    const viaMonitor = pacerRig();
    click(viaMonitor, "pacer");
    click(viaMonitor, "monitor");
    expect(modeOf(viaMonitor)).toBe("monitoring");
    click(viaMonitor, "pacer");
    expect(pacerOf(viaMonitor).panel).toBe("basic");
  });

  it("C3-PAC-005 C3-CPR-017 entering pacer mode switches a running CPR metronome off once, by the region metronome: the pacer sends no cprMetronome of its own", () => {
    const harness = metronomeRig();
    applyMode(harness, "adult30to2");
    expect(metronomeOf(harness).phase).toBe("compressions");
    click(harness, "pacer");
    expect(metronomeOf(harness).phase).toBe("off");
    expect(sentPatterns(harness)).toEqual([
      { on: true, ratio: "30:2", patient: "adult" },
      { on: false },
    ]);
    click(harness, "soft4");
    click(harness, "monitor");
    click(harness, "pacer");
    expect(sentPatterns(harness)).toHaveLength(2);
  });

  it("C3-PAC-006 PA01 PA02 PA28 PA49 entering pacer mode logs Pacer mode activated, leaving it Pacer mode deactivated, with the pacer inactive or active", () => {
    const harness = pacerModeRig();
    click(harness, "monitor");
    click(harness, "pacer");
    click(harness, "pacer");
    expect(logLines(harness)).toEqual([
      "Pacer mode activated",
      "Pacer mode deactivated",
      "Pacer mode activated",
      "Pacer mode deactivated",
    ]);
  });

  it("C3-PAC-087 PA28 PA02 leaving pacer mode at 0 mA keeps mode and frequency, and the next entry shows them", () => {
    const harness = pacerModeRig();
    click(harness, "soft5");
    detents(harness, -1, 2);
    click(harness, "soft7");
    click(harness, "soft4");
    click(harness, "soft3");
    click(harness, "monitor");
    expect(pacerOf(harness)).toMatchObject({ mode: "fix", frequency: 60, intensityMa: 0 });
    click(harness, "pacer");
    expect(pacerOf(harness)).toMatchObject({ panel: "basic", mode: "fix", frequency: 60 });
  });

  it("C3-PAC-081 PA47 the Pacer key in AED mode and in manual mode enters pacer mode", () => {
    for (const key of ["aed", "manual"] as const) {
      const harness = pacerRig();
      click(harness, key);
      harness.clock.advanceBy(2000);
      click(harness, "pacer");
      expect(modeOf(harness)).toBe("pacer");
      expect(pacerOf(harness).panel).toBe("placement");
    }
  });

  it("C3-PAC-080 C3-SET-121 the Pacer key opens pacer mode without a code, also when the manual-mode code is required", () => {
    const setup = profileWith({ access: { manualDefibCodeRequired: true } });
    const harness = startMachine({ hooks: DEVICE_AREA_HOOKS, setup });
    powerOn(harness);
    click(harness, "pacer");
    expect(modeOf(harness)).toBe("pacer");
    expect(snapshotOf(harness).matches({ on: { prompt: "none" } })).toBe(true);
  });

  it("C3-PAC-078 the setup profile has no pacer group and the pacer settings are constants", () => {
    expect(Object.keys(monitorC3FactoryProfile)).not.toContain("pacer");
  });
});

/** A way to end a selection. */
type End = (harness: Harness) => void;

const ENDINGS: readonly (readonly [string, End])[] = [
  [
    "OK",
    (harness): void => {
      click(harness, "soft7");
    },
  ],
  [
    "a jog press",
    (harness): void => {
      send(harness, { type: "dial.press" });
    },
  ],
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
    "10 s without a detent",
    (harness): void => {
      harness.clock.advanceBy(10_000);
    },
  ],
];

describe("selecting a field", () => {
  it("C3-PAC-019 PA04 softkey 3 selects the intensity field: jog symbol, Select intensity, Intens. greyed, OK at 7", () => {
    const harness = pacerModeRig();
    click(harness, "soft3");
    expect(pacerOf(harness).panel).toBe("editIntensity");
    expect(instructionOf(harness)).toBe("selectIntensity");
    expect(jogSymbolOf(harness)).toBe(true);
    expect(labelsOf(harness)).toEqual(["-", "-", "intens*", "mode", "freq", "-", "ok"]);
  });

  it("C3-PAC-025 PA05 softkey 5 selects the frequency field in the same way", () => {
    const harness = pacerModeRig();
    click(harness, "soft5");
    expect(pacerOf(harness).panel).toBe("editFrequency");
    expect(instructionOf(harness)).toBe("selectFrequency");
    expect(jogSymbolOf(harness)).toBe(true);
    expect(labelsOf(harness)).toEqual(["-", "-", "intens", "mode", "freq*", "-", "ok"]);
  });

  it("C3-PAC-019 PA04 a highlight or a context menu closes when a pacer softkey acts", () => {
    const harness = pacerModeRig();
    detents(harness, 1);
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
    click(harness, "soft3");
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
    expect(pacerOf(harness).panel).toBe("editIntensity");
  });

  it.each(ENDINGS)(
    "C3-PAC-023 PA09 %s ends the selection and shows the basic panel",
    (_name, end) => {
      const harness = pacerModeRig();
      click(harness, "soft3");
      end(harness);
      expect(pacerOf(harness)).toMatchObject({ panel: "basic", selectionStart: undefined });
      expect(labelsOf(harness)).toEqual(BASIC_LABELS);
    },
  );

  it("C3-PAC-023 OQ-721 the selection lasts 10 s from the last detent: 9.999 s keep it, a detent restarts the time", () => {
    const harness = pacerModeRig();
    click(harness, "soft5");
    harness.clock.advanceBy(9999);
    expect(pacerOf(harness).panel).toBe("editFrequency");
    detents(harness, 1);
    harness.clock.advanceBy(9999);
    expect(pacerOf(harness).panel).toBe("editFrequency");
    harness.clock.advanceBy(1);
    expect(pacerOf(harness).panel).toBe("basic");
    expect(pacerOf(harness).frequency).toBe(75);
  });

  it("C3-PAC-023 C3-PAC-075 PA09 the value stays and is logged once when it differs from the value at the start of the selection", () => {
    const harness = pacerModeRig();
    click(harness, "soft5");
    detents(harness, 1, 2);
    detents(harness, -1, 2);
    click(harness, "soft7");
    click(harness, "soft5");
    detents(harness, -1, 3);
    click(harness, "soft7");
    expect(pacerOf(harness).frequency).toBe(55);
    expect(logLines(harness)).toEqual(["Pacer mode activated", "Pacer frequency 55/min selected"]);
  });

  it("C3-PAC-020 C3-PAC-026 OQ-721 a detent that changes nothing restarts the 10 s of the selection too", () => {
    const frequency = pacerModeRig();
    click(frequency, "soft5");
    detents(frequency, -1, 8);
    expect(pacerOf(frequency).frequency).toBe(30);
    frequency.clock.advanceBy(9999);
    detents(frequency, -1);
    frequency.clock.advanceBy(9999);
    expect(pacerOf(frequency).panel).toBe("editFrequency");
    frequency.clock.advanceBy(1);
    expect(pacerOf(frequency).panel).toBe("basic");
    const intensity = pacerModeRig();
    send(intensity, { type: "patient.cableOff" });
    click(intensity, "soft3");
    intensity.clock.advanceBy(9999);
    detents(intensity, 1);
    intensity.clock.advanceBy(9999);
    expect(pacerOf(intensity).panel).toBe("editIntensity");
  });

  it("C3-PAC-028 PA53 the softkey of the other field switches the selection, logs the left field and restarts the 10 s", () => {
    const harness = pacerModeRig();
    click(harness, "soft5");
    detents(harness, 1, 2);
    harness.clock.advanceBy(9000);
    click(harness, "soft3");
    expect(pacerOf(harness).panel).toBe("editIntensity");
    expect(logLines(harness)).toContain("Pacer frequency 80/min selected");
    harness.clock.advanceBy(9999);
    expect(pacerOf(harness).panel).toBe("editIntensity");
    click(harness, "soft5");
    expect(pacerOf(harness).panel).toBe("editFrequency");
  });

  it("C3-PAC-019 C3-PAC-025 the greyed softkey of the selected field has no effect", () => {
    const harness = pacerModeRig();
    click(harness, "soft3");
    click(harness, "soft3");
    expect(pacerOf(harness).panel).toBe("editIntensity");
    click(harness, "soft5");
    click(harness, "soft5");
    expect(pacerOf(harness).panel).toBe("editFrequency");
  });

  it("C3-PAC-064 PA12 PA45 without the pads plugged in the instruction asks for the cable, a detent up from 0 mA has no effect and the frequency can be set", () => {
    const harness = pacerModeRig();
    send(harness, { type: "patient.cableOff" });
    expect(instructionOf(harness)).toBe("connectPacerCable");
    click(harness, "soft3");
    detents(harness, 1, 3);
    expect(pacerOf(harness)).toMatchObject({ intensityMa: 0, therapy: "inactive" });
    expect(instructionOf(harness)).toBe("selectIntensity");
    click(harness, "soft7");
    expect(instructionOf(harness)).toBe("connectPacerCable");
    click(harness, "soft5");
    detents(harness, 1);
    click(harness, "soft7");
    expect(pacerOf(harness).frequency).toBe(75);
    send(harness, { type: "patient.cableOn" });
    expect(instructionOf(harness)).toBe("selectIntensityFrequency");
    expect(pacingActions(harness)).toEqual([]);
  });
});
