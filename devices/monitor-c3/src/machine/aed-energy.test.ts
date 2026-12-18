import { describe, expect, it } from "vitest";

import { AED_PANEL_MS } from "../therapy/therapy-times.js";
import {
  ASYSTOLE_PATIENT,
  PADS_OFF_PATIENT,
  SHOCKABLE,
  UNLOCKED_SETUP,
  actionsOfType,
  aedInstructionOf,
  aedLabelsOf,
  aedOf,
  aedRig,
  analysisRig,
  monitoringRig,
  readyRig,
} from "./aed-rig.test-support.js";
import {
  click,
  dialPress,
  enterManual,
  hold,
  rotate,
  send,
  snapshotOf,
} from "./harness.test-support.js";
import { instructionOf, logTexts, therapyOf } from "./manual-rig.test-support.js";
import { menuViewOf } from "./menu-view.js";
import { menuModelOf } from "./selectors/menu-model.js";
import { therapyDisplayOf } from "./selectors/therapy.js";

import type { Harness } from "./harness.test-support.js";

function displayOf(harness: Harness): ReturnType<typeof therapyDisplayOf> {
  return therapyDisplayOf(snapshotOf(harness), harness.clock.now());
}

function jogSymbol(harness: Harness): boolean | undefined {
  const { context } = snapshotOf(harness);
  return context.hooks.instructionText(menuViewOf(context))?.jogSymbol;
}

function unlockedRig(): Harness {
  return aedRig(SHOCKABLE, { setup: UNLOCKED_SETUP });
}

describe("selecting the AED energy", () => {
  it("C3-AED-065 C3-SET-085 the selection is active at the AED entry: the box is highlighted and the jog symbol precedes Press Analyse", () => {
    const harness = unlockedRig();
    expect(aedOf(harness).energySelecting).toBe(true);
    expect(displayOf(harness)?.energyHighlighted).toBe(true);
    expect(jogSymbol(harness)).toBe(true);
  });

  it("C3-AED-065 AE37 C3-AED-067 the jog dial steps the energy through the list, clockwise larger, and every step is logged", () => {
    const harness = unlockedRig();
    rotate(harness, -1, 2);
    expect(therapyOf(harness).aedEnergyJ).toBe(190);
    expect(displayOf(harness)?.energyJ).toBe(190);
    expect(logTexts(harness).slice(-2)).toEqual([
      "Energy selection 195 J",
      "Energy selection 190 J",
    ]);
    rotate(harness, 1, 2);
    expect(therapyOf(harness).aedEnergyJ).toBe(200);
  });

  it("C3-AED-065 OQ-684 the list does not wrap: 200 J clockwise and 2 J counter-clockwise change nothing", () => {
    const harness = unlockedRig();
    const logs = logTexts(harness).length;
    rotate(harness, 1, 3);
    expect(therapyOf(harness).aedEnergyJ).toBe(200);
    expect(logTexts(harness)).toHaveLength(logs);
    rotate(harness, -1, 60);
    expect(therapyOf(harness).aedEnergyJ).toBe(2);
    rotate(harness, -1, 3);
    expect(therapyOf(harness).aedEnergyJ).toBe(2);
  });

  it("C3-AED-065 AE38 a jog press confirms the energy: the box is plain, the symbol goes, the jog dial navigates the fields again", () => {
    const harness = unlockedRig();
    dialPress(harness);
    expect(aedOf(harness).energySelecting).toBe(false);
    expect(displayOf(harness)?.energyHighlighted).toBe(false);
    expect(jogSymbol(harness)).toBe(false);
    rotate(harness, 1);
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
    expect(therapyOf(harness).aedEnergyJ).toBe(200);
  });

  it("C3-AED-065 AE35 AE36 the softkeys Energy, 100 and 200: Energy activates the selection again, 100 and 200 set the energy at once and log it", () => {
    const harness = unlockedRig();
    dialPress(harness);
    click(harness, "soft2");
    expect(aedOf(harness).energySelecting).toBe(true);
    click(harness, "soft3");
    expect(therapyOf(harness).aedEnergyJ).toBe(100);
    expect(logTexts(harness).at(-1)).toBe("Energy selection 100 J");
    click(harness, "soft4");
    expect(therapyOf(harness).aedEnergyJ).toBe(200);
    click(harness, "soft4");
    expect(logTexts(harness).slice(-2)).toEqual([
      "Energy selection 200 J",
      "Energy selection 200 J",
    ]);
    expect(aedOf(harness).energySelecting).toBe(true);
  });

  it("C3-AED-065 C3-AED-067 the selected energy is the one that is charged and delivered, and it stays for later analyses", () => {
    const harness = unlockedRig();
    click(harness, "soft3");
    click(harness, "analyse");
    harness.clock.advanceBy(5200 + 2900 + 1000);
    expect(aedOf(harness).phase).toBe("deliverShock");
    hold(harness, "shock", 200);
    expect(actionsOfType(harness, "defibrillate").map((action) => action.energyJ)).toEqual([100]);
    harness.clock.advanceBy(4600);
    click(harness, "analyse");
    expect(therapyOf(harness).aedEnergyJ).toBe(100);
  });

  it("C3-AED-065 OQ-658 the selection ends at the start of the analysis and is active again at every return to an idle state", () => {
    const shock = readyRig(SHOCKABLE, { setup: UNLOCKED_SETUP });
    expect(aedOf(shock).energySelecting).toBe(false);
    hold(shock, "shock", 200);
    expect(aedOf(shock).energySelecting).toBe(true);
    expect(jogSymbol(shock)).toBe(true);
    expect(aedInstructionOf(shock)).toBe("shockPerformedCpr");
    const none = analysisRig(ASYSTOLE_PATIENT, { setup: UNLOCKED_SETUP });
    expect(jogSymbol(none)).toBe(false);
    none.clock.advanceBy(8600);
    expect(aedOf(none).energySelecting).toBe(true);
    expect(jogSymbol(none)).toBe(true);
    const aborted = readyRig(SHOCKABLE, { setup: UNLOCKED_SETUP });
    click(aborted, "soft7");
    expect(aedOf(aborted).energySelecting).toBe(true);
    const cancelled = analysisRig(SHOCKABLE, { setup: UNLOCKED_SETUP });
    click(cancelled, "soft7");
    expect(aedOf(cancelled).energySelecting).toBe(true);
  });

  it("C3-AED-065 the energy softkeys are not offered during the warning, the analysis and the charge states", () => {
    const harness = analysisRig(SHOCKABLE, { setup: UNLOCKED_SETUP });
    expect(aedLabelsOf(harness).slice(1, 4)).toEqual(["-", "-", "-"]);
    click(harness, "soft3");
    expect(therapyOf(harness).aedEnergyJ).toBe(200);
    harness.clock.advanceBy(11_000);
    expect(aedLabelsOf(harness).slice(1, 4)).toEqual(["-", "-", "-"]);
    rotate(harness, -1, 3);
    expect(therapyOf(harness).aedEnergyJ).toBe(200);
  });

  it("C3-AED-065 without the therapy cable the energy cannot be selected: no softkeys, the jog dial navigates, the box shows 0 J", () => {
    const harness = monitoringRig(SHOCKABLE, { setup: UNLOCKED_SETUP });
    send(harness, { type: "patient.cableOff" });
    click(harness, "aed");
    harness.clock.advanceBy(AED_PANEL_MS);
    expect(displayOf(harness)).toMatchObject({ energyJ: 0, energyHighlighted: false });
    expect(jogSymbol(harness)).toBe(false);
    rotate(harness, 1);
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
    expect(therapyOf(harness).aedEnergyJ).toBe(200);
  });

  it("C3-AED-065 with the pads off the patient the energy can be selected in aed.connect", () => {
    const harness = monitoringRig(PADS_OFF_PATIENT, { setup: UNLOCKED_SETUP });
    click(harness, "aed");
    expect(aedOf(harness).phase).toBe("connect");
    rotate(harness, -1);
    expect(therapyOf(harness).aedEnergyJ).toBe(195);
    expect(jogSymbol(harness)).toBe(true);
  });
});

describe("the energy locked", () => {
  it("C3-AED-066 C3-SET-085 with Locked the box stays plain, no jog symbol appears in any state and no energy softkeys stand", () => {
    const harness = readyRig();
    expect(displayOf(harness)?.energyHighlighted).toBe(false);
    hold(harness, "shock", 200);
    expect(displayOf(harness)?.energyHighlighted).toBe(false);
    expect(jogSymbol(harness)).toBe(false);
    expect(aedLabelsOf(harness)).toEqual(["metronome", "-", "-", "-", "-", "connect", "cancel"]);
    click(harness, "soft3");
    click(harness, "soft2");
    expect(therapyOf(harness).aedEnergyJ).toBe(200);
    expect(aedOf(harness).energySelecting).toBe(false);
  });

  it("C3-AED-080 OQ-665 AE39 with Locked the jog dial highlights fields and a press opens their context menu in every AED state", () => {
    const harness = aedRig();
    rotate(harness, 1);
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
    dialPress(harness);
    expect(menuModelOf(snapshotOf(harness))?.kind).toBe("context");
    expect(aedOf(harness).phase).toBe("pressAnalyse");
  });

  it("C3-AED-080 C3-CTL-038 the AED state continues while a context menu is open", () => {
    const harness = analysisRig();
    rotate(harness, 1);
    dialPress(harness);
    expect(menuModelOf(snapshotOf(harness))?.kind).toBe("context");
    harness.clock.advanceBy(8600);
    expect(actionsOfType(harness, "analysisDecided")).toHaveLength(1);
  });

  it("C3-CTL-038 C3-AED-080 a jog detent belongs to an open softkey menu, not to the selected energy", () => {
    const harness = unlockedRig();
    click(harness, "soft1");
    rotate(harness, -1);
    expect(therapyOf(harness).aedEnergyJ).toBe(200);
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeDefined();
  });
});

describe("the energy of AED mode and manual mode", () => {
  it("C3-AED-067 the AED energy is separate from the manual energy and a changed AED energy stays for later entries of the mission", () => {
    const harness = unlockedRig();
    rotate(harness, -1, 4);
    expect(therapyOf(harness).aedEnergyJ).toBe(180);
    enterManual(harness);
    expect(therapyOf(harness).energyJ).toBe(200);
    expect(instructionOf(harness)?.text).toBe("assessHeartRhythm");
    rotate(harness, -1, 2);
    expect(therapyOf(harness).energyJ).toBe(190);
    click(harness, "aed");
    expect(therapyOf(harness).aedEnergyJ).toBe(180);
    expect(displayOf(harness)?.energyJ).toBe(180);
  });
});
