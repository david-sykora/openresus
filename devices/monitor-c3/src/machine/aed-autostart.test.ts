import { describe, expect, it } from "vitest";

import { AED_PANEL_MS } from "../therapy/therapy-times.js";
import {
  ASYSTOLE_PATIENT,
  AUTOSTART_SETUP,
  PADS_OFF_PATIENT,
  SHOCKABLE,
  actionsOfType,
  aedInstructionOf,
  aedOf,
  aedRig,
  analysisRig,
  changePatient,
  monitoringRig,
  readyRig,
  startedVoices,
} from "./aed-rig.test-support.js";
import {
  click,
  dialPress,
  enterManual,
  hold,
  profileWith,
  rotate,
  snapshotOf,
} from "./harness.test-support.js";
import { logTexts, therapyOf, therapyTones } from "./manual-rig.test-support.js";
import { therapyDisplayOf } from "./selectors/therapy.js";

import type { Harness } from "./harness.test-support.js";

function displayOf(harness: Harness): ReturnType<typeof therapyDisplayOf> {
  return therapyDisplayOf(snapshotOf(harness), harness.clock.now());
}

function raised(harness: Harness, type: string): number {
  return harness.events.filter((event) => event === type).length;
}

function metronomeTones(harness: Harness): number {
  return therapyTones(harness).filter((effect) => effect.id === "tone-metronome").length;
}

describe("Autostart", () => {
  it("C3-AED-059 C3-SET-088 AE02 with Autostart the AED key leads to the warning: the text, the voice at once, the selection ends, the metronome pauses, no analysis yet", () => {
    const setup = profileWith({ defib: { aedAnalysisAutostart: true, aedEnergyLocked: false } });
    const harness = monitoringRig(SHOCKABLE, { setup });
    click(harness, "aed");
    harness.clock.advanceBy(AED_PANEL_MS);
    expect(aedOf(harness)).toMatchObject({ phase: "autoWarning", energySelecting: false });
    expect(aedInstructionOf(harness)).toBe("doNotTouchAnalysing");
    expect(startedVoices(harness)).toEqual(["voice-do-not-touch-analysing"]);
    expect(raised(harness, "metronome.pause")).toBe(1);
    expect(actionsOfType(harness, "analysisStarted")).toEqual([]);
    expect(displayOf(harness)).toMatchObject({ autoAnalyse: true, progressSteps: undefined });
    expect(therapyOf(harness).cpr.running).toBe(false);
  });

  it("C3-AED-059 C3-AED-034 AE12 after 3 s the analysis starts: analysisStarted, the log, the CPR timer, Analysing heart rhythm, and the voice is not repeated", () => {
    const harness = aedRig(SHOCKABLE, { setup: AUTOSTART_SETUP });
    harness.clock.advanceBy(2999);
    expect(aedOf(harness).phase).toBe("autoWarning");
    expect(actionsOfType(harness, "analysisStarted")).toEqual([]);
    harness.clock.advanceBy(1);
    const t0 = harness.clock.now();
    expect(aedOf(harness)).toMatchObject({ phase: "analysing", startedBy: "autostart", t0Ms: t0 });
    expect(aedInstructionOf(harness)).toBe("analysingHeartRhythm");
    expect(actionsOfType(harness, "analysisStarted")).toEqual([
      { type: "analysisStarted", at: t0 },
    ]);
    expect(logTexts(harness).at(-1)).toBe("ECG analysis started");
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(displayOf(harness)?.progressSteps).toBe(0);
    harness.clock.advanceBy(8600);
    expect(startedVoices(harness)).toEqual(["voice-do-not-touch-analysing"]);
  });

  it("C3-AED-059 the Auto Analyse label shows during the whole mission in AED mode with Autostart, the analysis included (OQ-664)", () => {
    const harness = aedRig(SHOCKABLE, { setup: AUTOSTART_SETUP });
    expect(displayOf(harness)?.autoAnalyse).toBe(true);
    harness.clock.advanceBy(5000);
    expect(aedOf(harness).phase).toBe("analysing");
    expect(displayOf(harness)?.autoAnalyse).toBe(true);
    const off = aedRig(SHOCKABLE);
    expect(displayOf(off)?.autoAnalyse).toBe(false);
  });

  it("C3-AED-059 AE06 electrodes becoming usable in aed.connect lead to the warning with Autostart", () => {
    const harness = monitoringRig(PADS_OFF_PATIENT, { setup: AUTOSTART_SETUP });
    click(harness, "aed");
    expect(aedOf(harness).phase).toBe("connect");
    changePatient(harness, SHOCKABLE);
    expect(aedOf(harness).phase).toBe("autoWarning");
    expect(startedVoices(harness)).toEqual(["voice-do-not-touch-analysing"]);
  });

  it("C3-AED-059 AE32 OQ-645 the end of the CPR interval leads to the warning and the analysis with Autostart, the result does not", () => {
    const harness = analysisRig(ASYSTOLE_PATIENT, { setup: AUTOSTART_SETUP });
    harness.clock.advanceBy(3000 + 8600);
    expect(aedOf(harness).phase).toBe("noShock");
    harness.clock.advanceBy(4600);
    expect(aedOf(harness).phase).toBe("cpr");
    harness.clock.advanceBy(120_000 - 4600 - 1);
    expect(aedOf(harness).phase).toBe("cpr");
    harness.clock.advanceBy(1);
    expect(aedOf(harness).phase).toBe("autoWarning");
    harness.clock.advanceBy(3000);
    expect(aedOf(harness).phase).toBe("analysing");
    expect(actionsOfType(harness, "analysisStarted")).toHaveLength(2);
  });

  it("C3-AED-059 the Analyse key keeps working in the idle states with Autostart", () => {
    const harness = analysisRig(SHOCKABLE, { setup: AUTOSTART_SETUP });
    click(harness, "soft7");
    expect(aedOf(harness).phase).toBe("cpr");
    click(harness, "analyse");
    expect(aedOf(harness)).toMatchObject({ phase: "analysing", startedBy: "key" });
    expect(aedInstructionOf(harness)).toBe("doNotTouch");
  });

  it("C3-AED-078 AE29 C3-AED-041 Cancel during the warning stops it: no analysis follows after the 3 s", () => {
    const harness = aedRig(SHOCKABLE, { setup: AUTOSTART_SETUP });
    harness.clock.advanceBy(1500);
    click(harness, "soft7");
    expect(aedOf(harness).phase).toBe("cpr");
    harness.clock.advanceBy(10_000);
    expect(actionsOfType(harness, "analysisStarted")).toEqual([]);
    expect(aedOf(harness).phase).toBe("cpr");
  });

  it("C3-AED-029 AE09 electrodes lost during the warning lead to aed.connect and no analysis starts", () => {
    const harness = aedRig(SHOCKABLE, { setup: AUTOSTART_SETUP });
    harness.clock.advanceBy(1000);
    changePatient(harness, PADS_OFF_PATIENT);
    expect(aedOf(harness).phase).toBe("connect");
    harness.clock.advanceBy(10_000);
    expect(actionsOfType(harness, "analysisStarted")).toEqual([]);
    expect(actionsOfType(harness, "analysisDecided")).toEqual([]);
  });

  it("C3-AED-041 the Analyse, Shock and AED keys have no effect during the warning", () => {
    const harness = aedRig(SHOCKABLE, { setup: AUTOSTART_SETUP });
    click(harness, "analyse");
    click(harness, "shock");
    click(harness, "aed");
    expect(aedOf(harness).phase).toBe("autoWarning");
    expect(actionsOfType(harness, "analysisStarted")).toEqual([]);
  });
});

describe("the metronome in AED mode", () => {
  const RUNNING = profileWith({ metronome: { autostartAed: "adult30to2" } });

  it("C3-SET-110 C3-CPR-018 C3-AED-060 CP23 Autostart metr. AED starts the metronome at the AED entry with the mode of the setup", () => {
    const harness = monitoringRig(SHOCKABLE, { setup: RUNNING });
    expect(snapshotOf(harness).context.metronome.phase).toBe("off");
    click(harness, "aed");
    expect(snapshotOf(harness).context.metronome).toMatchObject({
      phase: "compressions",
      mode: "adult30to2",
    });
    expect(metronomeTones(harness)).toBe(1);
    expect(actionsOfType(harness, "cprMetronome")).toHaveLength(1);
    harness.clock.advanceBy(AED_PANEL_MS);
    expect(displayOf(harness)?.metronomeModeKey).toBe("device.monitorC3.msg.metronomeAdult30");
  });

  it("C3-SET-110 C3-CPR-018 CP23 the metronome starts at the entry from manual and pacer mode too, and a running metronome is unchanged", () => {
    const manual = monitoringRig(SHOCKABLE, { setup: RUNNING });
    enterManual(manual);
    click(manual, "aed");
    expect(snapshotOf(manual).context.metronome.phase).toBe("compressions");
    const sent = actionsOfType(manual, "cprMetronome").length;
    click(manual, "monitor");
    click(manual, "aed");
    expect(actionsOfType(manual, "cprMetronome")).toHaveLength(sent);
    const pacer = monitoringRig(SHOCKABLE, { setup: RUNNING });
    click(pacer, "pacer");
    click(pacer, "aed");
    expect(snapshotOf(pacer).context.metronome.phase).toBe("compressions");
  });

  it("C3-SET-110 C3-CPR-018 with Autostart metr. AED Off the metronome stays off at the AED entry", () => {
    const harness = aedRig(SHOCKABLE);
    expect(snapshotOf(harness).context.metronome.phase).toBe("off");
    expect(displayOf(harness)?.metronomeModeKey).toBeUndefined();
  });

  it("C3-AED-061 C3-CPR-016 C3-CPR-022 C3-SND-010 CP18 the metronome pauses at the start of the analysis, keeps its line and resumes at a non-shockable result", () => {
    const harness = aedRig(ASYSTOLE_PATIENT, { setup: RUNNING });
    harness.clock.advanceBy(2000);
    const tones = metronomeTones(harness);
    expect(tones).toBeGreaterThan(1);
    click(harness, "analyse");
    expect(snapshotOf(harness).context.metronome.phase).toBe("paused");
    harness.clock.advanceBy(8599);
    expect(metronomeTones(harness)).toBe(tones);
    expect(displayOf(harness)?.metronomeModeKey).toBe("device.monitorC3.msg.metronomeAdult30");
    expect(actionsOfType(harness, "cprMetronome")).toHaveLength(1);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).context.metronome.phase).toBe("compressions");
    expect(metronomeTones(harness)).toBe(tones + 1);
  });

  it("C3-AED-061 C3-CPR-015 after a shockable result the metronome stays paused and resumes at the shock", () => {
    const harness = analysisRig(SHOCKABLE, { setup: RUNNING });
    harness.clock.advanceBy(10_600);
    expect(snapshotOf(harness).context.metronome.phase).toBe("paused");
    const tones = metronomeTones(harness);
    hold(harness, "shock", 200);
    expect(snapshotOf(harness).context.metronome.phase).toBe("compressions");
    expect(metronomeTones(harness)).toBe(tones + 1);
  });

  it("C3-AED-061 C3-CPR-015 AE33 OQ-675 10 s after readiness without a shock, and at Cancel, the metronome resumes", () => {
    const resume = readyRig(SHOCKABLE, { setup: RUNNING });
    expect(snapshotOf(resume).context.metronome.phase).toBe("paused");
    resume.clock.advanceBy(9999);
    expect(snapshotOf(resume).context.metronome.phase).toBe("paused");
    resume.clock.advanceBy(1);
    expect(snapshotOf(resume).context.metronome.phase).toBe("compressions");
    const cancel = readyRig(SHOCKABLE, { setup: RUNNING });
    click(cancel, "soft7");
    expect(snapshotOf(cancel).context.metronome.phase).toBe("compressions");
  });

  it("C3-AED-061 OQ-675 Cancel during an analysis and electrodes lost resume the metronome", () => {
    const cancel = analysisRig(SHOCKABLE, { setup: RUNNING });
    expect(snapshotOf(cancel).context.metronome.phase).toBe("paused");
    click(cancel, "soft7");
    expect(snapshotOf(cancel).context.metronome.phase).toBe("compressions");
    const lost = analysisRig(SHOCKABLE, { setup: RUNNING });
    changePatient(lost, PADS_OFF_PATIENT);
    expect(snapshotOf(lost).context.metronome.phase).toBe("compressions");
  });

  it("C3-AED-061 CP22 C3-CPR-022 a mode applied during the pause takes effect when the metronome resumes", () => {
    const harness = analysisRig(ASYSTOLE_PATIENT, { setup: RUNNING });
    click(harness, "soft1");
    rotate(harness, -1);
    dialPress(harness);
    expect(snapshotOf(harness).context.metronome).toMatchObject({
      phase: "paused",
      mode: "adultContinuous",
    });
    expect(displayOf(harness)?.metronomeModeKey).toBe("device.monitorC3.msg.metronomeAdultCont");
    harness.clock.advanceBy(8600);
    expect(snapshotOf(harness).context.metronome).toMatchObject({
      phase: "compressions",
      mode: "adultContinuous",
    });
  });

  it("C3-AED-063 C3-CPR-017 leaving AED mode: monitoring and manual mode keep the metronome running, pacer mode stops it", () => {
    for (const [key, phase] of [
      ["monitor", "compressions"],
      ["manual", "compressions"],
      ["pacer", "off"],
    ] as const) {
      const harness = aedRig(SHOCKABLE, { setup: RUNNING });
      click(harness, key);
      harness.clock.advanceBy(1500);
      expect(snapshotOf(harness).context.metronome.phase).toBe(phase);
    }
    const pacer = aedRig(SHOCKABLE, { setup: RUNNING });
    click(pacer, "pacer");
    expect(actionsOfType(pacer, "cprMetronome").at(-1)).toMatchObject({
      type: "cprMetronome",
      on: false,
    });
  });

  it("C3-AED-061 OQ-675 OQ-805 leaving AED mode during the analysis ends the pause: a running metronome resumes in monitoring mode", () => {
    const harness = analysisRig(SHOCKABLE, { setup: RUNNING });
    expect(snapshotOf(harness).context.metronome.phase).toBe("paused");
    click(harness, "monitor");
    expect(snapshotOf(harness).context.metronome.phase).toBe("compressions");
  });

  it("C3-AED-060 C3-CPR-001 AE40 the Metronome softkey opens the metronome menu in every kind of AED state, and the AED state runs on under it", () => {
    const harness = analysisRig(SHOCKABLE);
    click(harness, "soft1");
    expect(snapshotOf(harness).context.ui.softkeyMenu?.definition.id).toBe("metronome");
    harness.clock.advanceBy(2000);
    expect(aedOf(harness).phase).toBe("analysing");
    const idle = aedRig();
    click(idle, "soft1");
    expect(snapshotOf(idle).context.ui.softkeyMenu?.definition.id).toBe("metronome");
  });
});
