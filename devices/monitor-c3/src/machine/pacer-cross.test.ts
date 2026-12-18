import { describe, expect, it } from "vitest";

import {
  hold,
  inState,
  profileWith,
  startMachine,
  powerOn,
  rotate,
  dialPress,
} from "./harness.test-support.js";
import {
  NO_ECG_CABLE,
  PACER_PATIENT,
  PADS_OFF,
  changePatient,
  click,
  detents,
  instructionOf,
  labelsOf,
  logLines,
  pacerModeRig,
  pacerOf,
  pacingActions,
  pacingPayloads,
  pulseTimes,
  runningRig,
  send,
  setIntensity,
  snapshotOf,
  textKeys,
} from "./pacer-rig.test-support.js";
import { messageLineOf } from "./selectors/message-line.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { Harness } from "./harness.test-support.js";

const LEAD_II_OFF: PatientOverrides = {
  attachments: { pads: true, ecgLeads: { set: "limb5", off: ["LL"] } },
};

const OK_CANCEL = ["-", "-", "-", "ok", "-", "-", "cancel"];
const YES_NO = ["-", "-", "yes", "-", "no", "-", "-"];

function modeOf(harness: Harness): string {
  return snapshotOf(harness).context.mode;
}

function lineKeysOf(harness: Harness): readonly string[] {
  return snapshotOf(harness).context.messages.line.map((item) => item.key);
}

/** Brings a running pacer into a state. */
type Reach = (harness: Harness) => void;

/** The pacer states in which the pacer is active, each reached from a running pacer at 10 mA. */
const ACTIVE_STATES: readonly (readonly [string, Reach])[] = [
  ["running", (): void => undefined],
  [
    "circuitOpen",
    (harness): void => {
      changePatient(harness, PADS_OFF);
    },
  ],
  [
    "paused",
    (harness): void => {
      click(harness, "soft6");
      click(harness, "soft3");
    },
  ],
  [
    "ecgPaused",
    (harness): void => {
      changePatient(harness, LEAD_II_OFF);
      click(harness, "soft5");
    },
  ],
  [
    "ecgPrompt",
    (harness): void => {
      changePatient(harness, LEAD_II_OFF);
    },
  ],
];

describe("the pacer behind monitoring mode", () => {
  it("C3-CTL-017 C3-CTL-019 C3-PAC-067 PA29 the Pacer key and the Monitor key switch to monitoring mode and the pacing goes on without interruption", () => {
    for (const key of ["pacer", "monitor"] as const) {
      const harness = runningRig();
      harness.clock.advanceBy(3000);
      click(harness, key);
      expect(modeOf(harness)).toBe("monitoring");
      expect(pacerOf(harness)).toMatchObject({
        panel: "hidden",
        therapy: "running",
        intensityMa: 10,
      });
      const pulses = pulseTimes(harness);
      harness.clock.advanceBy(6000);
      const later = pulseTimes(harness);
      expect(later.length).toBeGreaterThan(pulses.length + 4);
      expect(later.slice(1).map((time, index) => time - (later.at(index) ?? 0))).toSatisfy(
        (gaps: number[]) => gaps.every((gap) => gap >= 857 && gap <= 858),
      );
      expect(pacingActions(harness)).toHaveLength(1);
    }
  });

  it("C3-PAC-067 PA29 an open selection ends as at Home and its value is logged", () => {
    const harness = runningRig();
    click(harness, "soft5");
    detents(harness, 1, 2);
    click(harness, "monitor");
    expect(pacerOf(harness)).toMatchObject({
      panel: "hidden",
      frequency: 80,
      selectionStart: undefined,
    });
    expect(logLines(harness).slice(-2)).toEqual([
      "Pacer frequency 80/min selected",
      "Pacer mode deactivated",
    ]);
  });

  it.each(ACTIVE_STATES)(
    "C3-PAC-067 PA29 PA46 an active pacer keeps its %s state behind monitoring mode; the Pacer key returns to the panel of that state without the picture",
    (state, reach) => {
      const harness = runningRig();
      reach(harness);
      const before = pacerOf(harness).therapy;
      expect(before).toBe(state);
      if (state === "ecgPrompt") {
        click(harness, "soft5");
      }
      const kept = pacerOf(harness).therapy;
      click(harness, "monitor");
      expect(pacerOf(harness).therapy).toBe(kept);
      click(harness, "pacer");
      expect(modeOf(harness)).toBe("pacer");
      expect(pacerOf(harness)).toMatchObject({ panel: "basic", therapy: kept });
    },
  );

  it("C3-PAC-090 OQ-750 PA30 the FIX prompt shows in the message line in the question style with Yes and No in place of the monitoring softkeys", () => {
    const harness = runningRig();
    click(harness, "monitor");
    expect(labelsOf(harness)[0]).toBe("qrsPt");
    changePatient(harness, LEAD_II_OFF);
    expect(lineKeysOf(harness)).toEqual(["switchPacerFix"]);
    expect(messageLineOf(snapshotOf(harness))?.item).toMatchObject({
      textKey: "device.monitorC3.msg.switchPacerFix",
      style: "question",
    });
    expect(labelsOf(harness)).toEqual(YES_NO);
    click(harness, "soft5");
    expect(lineKeysOf(harness)).toEqual(["noEcgCableDemand"]);
    expect(messageLineOf(snapshotOf(harness))?.item.style).toBe("information");
    expect(labelsOf(harness)[0]).toBe("qrsPt");
    changePatient(harness, PACER_PATIENT);
    expect(lineKeysOf(harness)).toEqual([]);
  });

  it("C3-PAC-090 the circuit-open text shows in the message line in the information style while it lasts; Pacing and Pause are not shown", () => {
    const harness = runningRig();
    click(harness, "monitor");
    expect(lineKeysOf(harness)).toEqual([]);
    changePatient(harness, PADS_OFF);
    expect(lineKeysOf(harness)).toEqual(["circuitOpen"]);
    changePatient(harness, PACER_PATIENT);
    expect(lineKeysOf(harness)).toEqual([]);
    const paused = runningRig();
    click(paused, "soft6");
    click(paused, "soft3");
    click(paused, "monitor");
    expect(lineKeysOf(paused)).toEqual([]);
  });

  it("C3-PAC-090 PA27 the text Pacer off goes into the message line when the pacer is switched off while the panel is not shown", () => {
    const harness = runningRig();
    click(harness, "soft7");
    click(harness, "soft3");
    click(harness, "monitor");
    expect(lineKeysOf(harness)).toEqual(["pacerOff"]);
    harness.clock.advanceBy(3000);
    expect(lineKeysOf(harness)).toEqual([]);
  });

  it("C3-PAC-090 C3-MSG-017 the notes of the pacer are of class info: they do not end the Not Implemented notice, and the power-down countdown stays above them and a prompt of the pacer above the countdown", () => {
    const notice = runningRig();
    click(notice, "monitor");
    send(notice, { type: "msg.add", key: "notImplemented" });
    changePatient(notice, PADS_OFF);
    expect(lineKeysOf(notice)).toEqual(["notImplemented", "circuitOpen"]);
    notice.clock.advanceBy(3000);
    expect(lineKeysOf(notice)).toEqual(["circuitOpen"]);
    const countdown = runningRig();
    click(countdown, "monitor");
    send(countdown, { type: "server.setMains", on: false });
    for (const slot of [1, 2, 3] as const) {
      send(countdown, { type: "server.setBattery", slot, levelPercent: 0 });
    }
    countdown.clock.advanceBy(2000);
    changePatient(countdown, PADS_OFF);
    expect(lineKeysOf(countdown)).toContain("circuitOpen");
    expect(messageLineOf(snapshotOf(countdown))?.item.textKey).toBe(
      "device.monitorC3.msg.systemPowerDown",
    );
    changePatient(countdown, PACER_PATIENT);
    changePatient(countdown, LEAD_II_OFF);
    expect(messageLineOf(snapshotOf(countdown))?.item.textKey).toBe(
      "device.monitorC3.msg.switchPacerFix",
    );
  });

  it("C3-PAC-090 in pacer mode the pacer texts stay in the instruction line and the message line is empty", () => {
    const harness = runningRig();
    changePatient(harness, PADS_OFF);
    expect(instructionOf(harness)).toBe("circuitOpen");
    expect(lineKeysOf(harness)).toEqual([]);
  });

  it("C3-PAC-094 C3-OPT-016 the keys without a function in pacer mode leave the pacing alone", () => {
    const harness = runningRig();
    const before = pacerOf(harness);
    for (const key of ["alarm", "event", "browser"] as const) {
      click(harness, key);
    }
    hold(harness, "home", 3500);
    expect(pacerOf(harness)).toMatchObject({
      therapy: "running",
      intensityMa: before.intensityMa,
      panel: "basic",
    });
    harness.clock.advanceBy(3000);
    expect(pulseTimes(harness).length).toBeGreaterThan(2);
  });
});

describe("the defibrillation prompt and a loss of lead II", () => {
  it("C3-PAC-055 C3-PAC-068 OQ-810 PA30 a loss of lead II replaces an open Switch off pacer? of a defibrillation key by the FIX prompt, also in monitoring mode", () => {
    const harness = runningRig();
    click(harness, "monitor");
    click(harness, "aed");
    expect(lineKeysOf(harness)).toEqual(["switchOffPacer"]);
    changePatient(harness, LEAD_II_OFF);
    expect(pacerOf(harness)).toMatchObject({ prompt: undefined, therapy: "ecgPrompt" });
    expect(lineKeysOf(harness)).toEqual(["switchPacerFix"]);
  });
});

describe("the defibrillation keys with the pacer active", () => {
  it.each([
    ["aed", "aed"],
    ["analyse", "aed"],
    ["manual", "manual"],
    ["charge", "manual"],
  ] as const)(
    "C3-PAC-068 PA36 PA37 C3-PAC-101 the %s key asks Switch off pacer? with OK and Cancel; OK resets the pacer, reports it off first and enters %s mode",
    (key, target) => {
      const harness = runningRig();
      click(harness, key);
      expect(modeOf(harness)).toBe("pacer");
      expect(pacerOf(harness).prompt).toEqual({ kind: "defib", target: key });
      expect(instructionOf(harness)).toBe("switchOffPacer");
      expect(labelsOf(harness)).toEqual(OK_CANCEL);
      harness.clock.advanceBy(2000);
      expect(pulseTimes(harness).length).toBeGreaterThan(0);
      click(harness, "soft4");
      harness.clock.advanceBy(2000);
      expect(modeOf(harness)).toBe(target);
      expect(pacerOf(harness)).toMatchObject({
        therapy: "inactive",
        mode: "demand",
        intensityMa: 0,
        frequency: 70,
        note: false,
        panel: "hidden",
      });
      expect(logLines(harness)).toContain("Pacer off");
      expect(pacingPayloads(harness).at(-1)).toMatchObject({
        on: false,
        currentMa: 0,
        rateBpm: 70,
      });
      const types = harness.actions.map((action) => action.type);
      expect(types.indexOf("pacingChanged", 2)).toBeGreaterThan(0);
    },
  );

  it("C3-PAC-101 PA37 pacingChanged on false is sent before the actions of the defibrillation mode", () => {
    const harness = runningRig(undefined, {
      setup: profileWith({ defib: { aedAnalysisAutostart: true } }),
    });
    click(harness, "aed");
    click(harness, "soft4");
    harness.clock.advanceBy(3000);
    const types = harness.actions.map((action) => action.type);
    const off = types.lastIndexOf("pacingChanged");
    expect(types.indexOf("analysisStarted")).toBeGreaterThan(off);
  });

  it("C3-PAC-068 PA38 Cancel keeps the pacer and the mode; pacing goes on", () => {
    const harness = runningRig();
    click(harness, "aed");
    click(harness, "soft7");
    expect(pacerOf(harness)).toMatchObject({
      prompt: undefined,
      therapy: "running",
      intensityMa: 10,
    });
    expect(modeOf(harness)).toBe("pacer");
    expect(instructionOf(harness)).toBe("pacing");
  });

  it("C3-PAC-068 PA38 OQ-731 10 s without an answer is Cancel; 9.999 s keep the prompt", () => {
    const harness = runningRig();
    click(harness, "manual");
    harness.clock.advanceBy(9999);
    expect(pacerOf(harness).prompt).toBeDefined();
    harness.clock.advanceBy(1);
    expect(pacerOf(harness).prompt).toBeUndefined();
    expect(modeOf(harness)).toBe("pacer");
  });

  it("C3-PAC-068 a second press of a defibrillation key during the prompt has no effect", () => {
    const harness = runningRig();
    click(harness, "aed");
    for (const key of ["aed", "analyse", "manual", "charge"] as const) {
      click(harness, key);
    }
    expect(pacerOf(harness).prompt).toEqual({ kind: "defib", target: "aed" });
    expect(modeOf(harness)).toBe("pacer");
  });

  it.each(ACTIVE_STATES)(
    "C3-PAC-068 OQ-733 the AED key asks Switch off pacer? in the %s state too",
    (state, reach) => {
      const harness = runningRig();
      reach(harness);
      click(harness, "aed");
      expect(pacerOf(harness).prompt).toEqual({ kind: "defib", target: "aed" });
      expect(pacerOf(harness).therapy).toBe(state === "ecgPrompt" ? "ecgPaused" : state);
      click(harness, "soft4");
      expect(modeOf(harness)).toBe("aed");
      expect(pacerOf(harness).therapy).toBe("inactive");
    },
  );

  it("C3-PAC-068 C3-PAC-090 C3-AED-007 PA36 in monitoring mode the prompt shows in the message line with OK and Cancel; OK enters AED mode as C3-AED-001", () => {
    const harness = runningRig();
    click(harness, "monitor");
    click(harness, "analyse");
    expect(lineKeysOf(harness)).toEqual(["switchOffPacer"]);
    expect(messageLineOf(snapshotOf(harness))?.item.style).toBe("question");
    expect(labelsOf(harness)).toEqual(OK_CANCEL);
    expect(modeOf(harness)).toBe("monitoring");
    click(harness, "soft4");
    expect(modeOf(harness)).toBe("aed");
    expect(lineKeysOf(harness)).toEqual([]);
    expect(snapshotOf(harness).context.therapy.aed?.phase).toBeDefined();
    expect(harness.actions.map((action) => action.type)).not.toContain("analysisStarted");
  });

  it("C3-PAC-068 C3-MAN-001 C3-SYN-020 Charge in monitoring mode with the pacer active asks first, then enters manual mode without a charge; the stored sync mode applies again", () => {
    const harness = runningRig();
    click(harness, "monitor");
    click(harness, "charge");
    expect(modeOf(harness)).toBe("monitoring");
    click(harness, "soft4");
    harness.clock.advanceBy(2000);
    expect(modeOf(harness)).toBe("manual");
    expect(snapshotOf(harness).context.therapy.phase).toBe("idle");
    expect(snapshotOf(harness).context.sync.mode).toBe("autoSync");
    expect(harness.actions.map((action) => action.type)).not.toContain("defibrillate");
  });

  it("C3-PAC-069 PA39 C3-PAC-087 with the pacer inactive the defibrillation keys leave pacer mode without a prompt; mode and frequency stay", () => {
    for (const [key, target] of [
      ["aed", "aed"],
      ["analyse", "aed"],
      ["manual", "manual"],
      ["charge", "manual"],
    ] as const) {
      const harness = pacerModeRig();
      click(harness, "soft5");
      detents(harness, 1, 2);
      click(harness, "soft7");
      click(harness, key);
      expect(modeOf(harness)).toBe(target);
      expect(pacerOf(harness)).toMatchObject({ frequency: 80, prompt: undefined, panel: "hidden" });
      expect(logLines(harness)).toContain("Pacer mode deactivated");
      expect(pacingActions(harness)).toEqual([]);
    }
  });

  it("C3-PAC-069 PA39 from the placement picture the defibrillation keys leave without a prompt", () => {
    const picture = startMachine({});
    powerOn(picture);
    click(picture, "pacer");
    expect(pacerOf(picture).panel).toBe("placement");
    click(picture, "aed");
    expect(modeOf(picture)).toBe("aed");
    expect(pacerOf(picture)).toMatchObject({ panel: "hidden", placementShown: true });
  });

  it("C3-PAC-070 the Shock key in pacer mode and in monitoring mode with the pacer active has no effect from this area", () => {
    const harness = runningRig();
    const before = pacerOf(harness);
    click(harness, "shock");
    expect(pacerOf(harness)).toBe(before);
    click(harness, "monitor");
    click(harness, "shock");
    expect(pacerOf(harness).therapy).toBe("running");
    expect(harness.actions.map((action) => action.type)).not.toContain("defibrillate");
  });
});

describe("the access code before manual mode", () => {
  const REQUIRED = profileWith({
    access: { manualDefibCodeRequired: true, manualDefibCode: "0278" },
  });

  function codeRig(): Harness {
    return runningRig(PACER_PATIENT, { setup: REQUIRED });
  }

  it("C3-SYN-020 C3-MAN-001 pacing and synchronisation never run together: manual mode is entered only with the pacer off", () => {
    const harness = runningRig();
    click(harness, "manual");
    harness.clock.advanceBy(5000);
    expect(modeOf(harness)).toBe("pacer");
    expect(snapshotOf(harness).context.therapy.phase).toBeUndefined();
    click(harness, "soft4");
    harness.clock.advanceBy(1500);
    expect(modeOf(harness)).toBe("manual");
    expect(pacerOf(harness).therapy).toBe("inactive");
  });

  it("C3-PAC-092 C3-MAN-001 OQ-558 Manual with the pacer active and the code required asks Switch off pacer? first; OK switches the pacer off and the code entry follows", () => {
    const harness = codeRig();
    click(harness, "manual");
    expect(pacerOf(harness).prompt).toEqual({ kind: "defib", target: "manual" });
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    click(harness, "soft4");
    expect(pacerOf(harness)).toMatchObject({ therapy: "inactive", intensityMa: 0 });
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" } } })).toBe(true);
    expect(modeOf(harness)).toBe("pacer");
  });

  it("C3-PAC-092 OQ-743 cancelling the code entry leaves the device in pacer mode with the inactive basic panel", () => {
    const harness = codeRig();
    click(harness, "charge");
    click(harness, "soft4");
    click(harness, "soft7");
    expect(modeOf(harness)).toBe("pacer");
    expect(pacerOf(harness)).toMatchObject({
      panel: "basic",
      therapy: "inactive",
      prompt: undefined,
    });
    expect(instructionOf(harness)).toBe("selectIntensityFrequency");
  });

  it("C3-PAC-092 OQ-743 No to Code invalid - Retry? leaves the device in pacer mode with the inactive basic panel; a right code enters manual mode", () => {
    const wrong = codeRig();
    click(wrong, "manual");
    click(wrong, "soft4");
    for (let digit = 0; digit < 4; digit += 1) {
      click(wrong, "soft1");
    }
    click(wrong, "soft5");
    expect(modeOf(wrong)).toBe("pacer");
    expect(pacerOf(wrong).panel).toBe("basic");
    const right = codeRig();
    click(right, "manual");
    click(right, "soft4");
    click(right, "soft1");
    click(right, "soft3");
    click(right, "soft6");
    click(right, "soft3");
    click(right, "soft4");
    right.clock.advanceBy(2000);
    expect(modeOf(right)).toBe("manual");
    expect(pacerOf(right).panel).toBe("hidden");
  });
});

describe("power off with the pacer active", () => {
  it.each(ACTIVE_STATES)(
    "C3-PAC-071 PA40 C3-PWR-028 the On/Off key opens Switch off pacer? - Power off? in the %s state, in pacer and in monitoring mode",
    (_state, reach) => {
      for (const monitoring of [false, true]) {
        const harness = runningRig();
        reach(harness);
        if (monitoring) {
          click(harness, "monitor");
        }
        click(harness, "on");
        expect(textKeys(harness)).toContain("switchOffPacerPowerOff");
        expect(labelsOf(harness)).toEqual(OK_CANCEL);
      }
    },
  );

  it("C3-PAC-071 PA40 Cancel and the 10 s timeout keep the device on with the pacing unchanged", () => {
    const harness = runningRig();
    click(harness, "on");
    click(harness, "soft7");
    expect(inState(harness, "on")).toBe(true);
    click(harness, "on");
    harness.clock.advanceBy(10_000);
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    expect(pacerOf(harness)).toMatchObject({ therapy: "running", intensityMa: 10 });
  });

  it("C3-PAC-071 C3-PAC-101 OQ-809 PA41 OK sends pacingChanged on false with the values of a reset before powerChanged on false", () => {
    const harness = runningRig();
    click(harness, "on");
    click(harness, "soft4");
    const types = harness.actions.map((action) => action.type);
    expect(types.slice(-2)).toEqual(["pacingChanged", "powerChanged"]);
    expect(pacingPayloads(harness).at(-1)).toEqual({
      on: false,
      rateBpm: 70,
      currentMa: 0,
      mode: "demand",
      paused: false,
      overdrive: false,
    });
  });

  it("C3-PAC-101 OQ-809 PA41 the hard off after 8 s sends pacingChanged on false before powerChanged on false", () => {
    const harness = runningRig();
    hold(harness, "on", 8000);
    const types = harness.actions.map((action) => action.type);
    expect(types.slice(-2)).toEqual(["pacingChanged", "powerChanged"]);
    expect(snapshotOf(harness).matches("off")).toBe(true);
  });

  it("C3-PAC-101 PA41 C3-PWR-048 power exhaustion sends the stop action of the pacer before powerChanged on false", () => {
    const harness = runningRig();
    send(harness, { type: "server.setMains", on: false });
    for (const slot of [1, 2, 3] as const) {
      send(harness, { type: "server.setBattery", slot, levelPercent: 0 });
    }
    harness.clock.advanceBy(11_000);
    const types = harness.actions.map((action) => action.type);
    expect(types.slice(-2)).toEqual(["pacingChanged", "powerChanged"]);
  });

  it("C3-PAC-071 the inactive pacer gets the normal Power off? prompt, and a power-off without an active pacer sends no pacer action", () => {
    const harness = pacerModeRig();
    click(harness, "on");
    expect(textKeys(harness)).toContain("powerOff");
    click(harness, "soft4");
    expect(harness.actions.map((action) => action.type)).not.toContain("pacingChanged");
  });

  it("C3-PWR-008 C3-PWR-027 after the power cycle the pacer is off and fresh; no pulse timer survives", () => {
    const harness = runningRig();
    hold(harness, "on", 8000);
    harness.clock.advanceBy(60_000);
    expect(pacerOf(harness).therapy).toBe("inactive");
    expect(pacerOf(harness).pulses).toEqual([]);
  });
});

describe("12-lead ECG and the pacer", () => {
  it("C3-PAC-072 C3-PAC-076 C3-L12-006 DG02 OQ-834 a 12-lead ECG request while the pacer is active shows the refusal for 3 s, restarted by a new press, and leaves the pacing alone; with the pacer at 0 mA the preview opens", () => {
    for (const active of [false, true]) {
      const harness = pacerModeRig();
      if (active) {
        setIntensity(harness, 10);
      }
      click(harness, "monitor");
      const before = pacerOf(harness);
      expect(labelsOf(harness)[4]).toBe("ecg12");
      click(harness, "soft5");
      expect(pacerOf(harness).therapy).toBe(before.therapy);
      expect(lineKeysOf(harness).includes("pacerActiveEcg12")).toBe(active);
      expect(snapshotOf(harness).context.ecg12.phase).toBe(active ? "closed" : "preview.filling");
      expect(textKeys(harness).includes("pacerActiveEcg12")).toBe(active);
    }
  });

  it("C3-PAC-072 C3-L12-006 DG02 the refusal ends 3 s after the last press; no tone and no device action but the pacing ones", () => {
    const harness = pacerModeRig();
    setIntensity(harness, 10);
    click(harness, "monitor");
    const actions = harness.actions.length;
    click(harness, "soft5");
    harness.clock.advanceBy(2999);
    expect(lineKeysOf(harness)).toContain("pacerActiveEcg12");
    click(harness, "soft5");
    harness.clock.advanceBy(2999);
    expect(lineKeysOf(harness)).toContain("pacerActiveEcg12");
    harness.clock.advanceBy(1);
    expect(lineKeysOf(harness)).not.toContain("pacerActiveEcg12");
    expect(harness.actions).toHaveLength(actions);
  });
});

describe("the screen area in pacer mode", () => {
  it("C3-PAC-093 PA48 the jog dial highlights fields in the basic panel and a press opens the context menu of a highlighted field; a press with no highlight has no effect", () => {
    const harness = pacerModeRig();
    dialPress(harness);
    expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
    rotate(harness, 1);
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
    dialPress(harness);
    expect(snapshotOf(harness).context.ui.menu).toBeDefined();
    expect(pacerOf(harness).panel).toBe("basic");
  });

  it("C3-PAC-093 the softkeys Intens., Freq. and Mode remove a highlight and close a context menu before they act", () => {
    for (const [key, panel] of [
      ["soft3", "editIntensity"],
      ["soft5", "editFrequency"],
      ["soft4", "modeSelect"],
    ] as const) {
      const harness = pacerModeRig();
      rotate(harness, 1);
      dialPress(harness);
      click(harness, key);
      expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
      expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
      expect(pacerOf(harness).panel).toBe(panel);
    }
  });

  it("C3-CTL-022 C3-PAC-074 C3-SCR-070 Back with a field highlighted removes the highlight; with nothing open it has no effect", () => {
    const harness = pacerModeRig();
    rotate(harness, 1);
    click(harness, "back");
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
    const before = pacerOf(harness);
    click(harness, "back");
    expect(pacerOf(harness)).toBe(before);
  });

  it("C3-CTL-023 C3-PAC-074 C3-SCR-071 Home ends any selection, closes the mode selection, removes a highlight and shows the basic panel; no value changes and the pacing goes on", () => {
    const harness = runningRig();
    click(harness, "soft5");
    detents(harness, 1);
    click(harness, "home");
    expect(pacerOf(harness)).toMatchObject({ panel: "basic", frequency: 75, therapy: "running" });
    click(harness, "soft4");
    click(harness, "home");
    expect(pacerOf(harness).panel).toBe("basic");
    rotate(harness, 1);
    click(harness, "home");
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
    expect(pacerOf(harness)).toMatchObject({ intensityMa: 10, mode: "demand" });
  });

  it("C3-CTL-038 C3-PAC-093 the jog dial belongs to the selected pacer field and does not highlight anything", () => {
    const harness = pacerModeRig();
    click(harness, "soft5");
    rotate(harness, 1, 2);
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
    expect(pacerOf(harness).frequency).toBe(80);
  });

  it("C3-PAC-093 the jog dial has no effect during the placement picture", () => {
    const harness = startMachine({});
    powerOn(harness);
    click(harness, "pacer");
    rotate(harness, 1);
    dialPress(harness);
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
    expect(pacerOf(harness).panel).toBe("placement");
  });
});

describe("the switch to manual mode from pacer mode", () => {
  it("OQ-807 C3-PAC-081 the pacer panel stays as it was at the Manual key, frozen, until the manual panel is in", () => {
    const harness = pacerModeRig();
    click(harness, "soft5");
    detents(harness, 1, 2);
    click(harness, "soft7");
    click(harness, "manual");
    expect(modeOf(harness)).toBe("manual");
    expect(pacerOf(harness).frozen).toMatchObject({ panel: "basic", frequency: 80 });
    expect(instructionOf(harness)).toBe("selectIntensityFrequency");
    expect(labelsOf(harness)).toEqual(["-", "-", "intens", "mode", "freq", "-", "-"]);
    harness.clock.advanceBy(1499);
    expect(pacerOf(harness).frozen).toBeDefined();
    harness.clock.advanceBy(1);
    expect(pacerOf(harness).frozen).toBeUndefined();
    expect(pacerOf(harness).panel).toBe("hidden");
  });

  it("OQ-807 the frozen panel takes no input", () => {
    const harness = pacerModeRig();
    click(harness, "manual");
    click(harness, "soft3");
    click(harness, "soft5");
    rotate(harness, 1);
    expect(pacerOf(harness)).toMatchObject({ intensityMa: 0, frequency: 70 });
    expect(pacerOf(harness).prompt).toBeUndefined();
  });

  it("C3-PAC-008 C3-ECG-003 OQ-742 lead II is preferred in pacer mode and while the pacer is active; when the preference ends a shown IIauto stays (OQ-639)", () => {
    const harness = pacerModeRig();
    expect(snapshotOf(harness).context.monitoring.ecg.label).toBe("ii");
    setIntensity(harness, 10);
    click(harness, "monitor");
    expect(snapshotOf(harness).context.monitoring.ecg.label).toBe("ii");
    click(harness, "pacer");
    click(harness, "soft7");
    click(harness, "soft3");
    click(harness, "monitor");
    expect(snapshotOf(harness).context.monitoring.ecg.label).toBe("ii");
  });

  it("C3-PAC-008 EC26 the pacer starting in monitoring mode brings lead II in although DE is valid", () => {
    const harness = pacerModeRig(NO_ECG_CABLE);
    expect(snapshotOf(harness).context.monitoring.ecg.label).toBe("de");
    click(harness, "monitor");
    changePatient(harness, PACER_PATIENT);
    expect(snapshotOf(harness).context.monitoring.ecg.label).toBe("de");
    click(harness, "pacer");
    expect(snapshotOf(harness).context.monitoring.ecg.label).toBe("ii");
  });

  it("C3-PAC-006 OQ-814 Pacer mode deactivated is written before the lines of the next mode", () => {
    const harness = pacerModeRig();
    click(harness, "aed");
    expect(logLines(harness).slice(-2)).toEqual([
      "Pacer mode deactivated",
      "Defibrillator activated (AED)",
    ]);
    expect(harness.events.indexOf("mode.leftPacer")).toBeLessThan(
      harness.events.lastIndexOf("mode.enterAed"),
    );
  });

  it("C3-PAC-086 C3-PAC-090 OQ-811 the note Pacer off lasts its 3 s in monitoring mode, and entering AED or manual mode ends it", () => {
    const monitoring = runningRig();
    click(monitoring, "soft7");
    click(monitoring, "soft3");
    click(monitoring, "monitor");
    monitoring.clock.advanceBy(2999);
    expect(lineKeysOf(monitoring)).toEqual(["pacerOff"]);
    for (const key of ["aed", "manual"] as const) {
      const harness = runningRig();
      click(harness, "soft7");
      click(harness, "soft3");
      click(harness, key);
      expect(pacerOf(harness).note).toBe(false);
      expect(lineKeysOf(harness)).toEqual([]);
    }
  });
});
