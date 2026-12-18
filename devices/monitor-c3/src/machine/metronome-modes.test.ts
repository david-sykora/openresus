import { describe, expect, it } from "vitest";

import { MONITOR_C3_SETUP_PROFILES, SetupProfileIdSchema } from "@openresus/protocol";
import type { MonitorC3SetupProfile } from "@openresus/protocol";

import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import {
  click,
  inState,
  powerOn,
  profileWith,
  rotate,
  send,
  sendPatient,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { idleRig, labelsOf, logTexts } from "./manual-rig.test-support.js";
import {
  applyMode,
  metronomeOf,
  metronomeRig,
  recordTones,
  sentPatterns,
  timesOf,
} from "./metronome-rig.test-support.js";
import { monitoringRig, qrsNow, toneGains } from "./monitoring-rig.test-support.js";
import { therapyDisplayOf } from "./selectors/therapy.js";

import type { MetronomeSelection } from "../metronome/metronome-step.js";
import type { Harness } from "./harness.test-support.js";

/** The time between two compression tones at 100/min. */
const PERIOD_MS = 600;

function stops(harness: Harness): number {
  return sentPatterns(harness).filter((pattern) => !pattern.on).length;
}

/** A device in manual mode with the metronome running in a mode, then switched to monitoring mode. */
function monitoringWithMetronome(mode: MetronomeSelection = "adult30to2"): Harness {
  const harness = metronomeRig();
  applyMode(harness, mode);
  click(harness, "monitor");
  return harness;
}

describe("the metronome and the CPR", () => {
  it("C3-CPR-012 starts and stops without starting the CPR timer, touching the shock counter or reporting anything but its own action", () => {
    const harness = metronomeRig();
    const before = snapshotOf(harness).context.therapy;
    applyMode(harness, "adult30to2");
    harness.clock.advanceBy(PERIOD_MS * 40);
    applyMode(harness, "off");
    const { cpr, shockCount } = snapshotOf(harness).context.therapy;
    expect(cpr).toEqual(before.cpr);
    expect(shockCount).toBe(before.shockCount);
    expect(harness.actions.map((action) => action.type)).toEqual([
      "powerChanged",
      "syncChanged",
      "cprMetronome",
      "cprMetronome",
    ]);
  });
});

describe("stopping at pacer entry", () => {
  it("C3-CPR-017 C3-MAN-053 CP20 the Pacer key switches the metronome off from manual mode: one cprMetronome { on: false }, one line, the next panel shows `Metronome: off`", () => {
    const harness = metronomeRig();
    applyMode(harness, "child15to2");
    harness.clock.advanceBy(2000);
    click(harness, "pacer");
    expect(metronomeOf(harness).phase).toBe("off");
    expect(sentPatterns(harness)).toEqual([
      { on: true, ratio: "15:2", patient: "child" },
      { on: false },
    ]);
    expect(logTexts(harness).filter((text) => text.startsWith("Metronome"))).toEqual([
      "Metronome child 15:2",
      "Metronome child off",
    ]);
    const tones = recordTones(harness);
    harness.clock.advanceBy(10_000);
    expect(tones).toEqual([]);
    click(harness, "pacer");
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    const display = therapyDisplayOf(snapshotOf(harness), harness.clock.now());
    expect(display).toBeDefined();
    expect(display?.metronomeModeKey).toBeUndefined();
  });

  it("C3-CPR-017 CP20 stops a metronome that runs on in monitoring mode when the Pacer key is pressed there", () => {
    const harness = monitoringWithMetronome();
    expect(metronomeOf(harness).phase).toBe("compressions");
    click(harness, "pacer");
    expect(metronomeOf(harness).phase).toBe("off");
    expect(sentPatterns(harness).at(-1)).toEqual({ on: false });
  });

  it("C3-CPR-017 CP20 stops a metronome in AED mode when the Pacer key is pressed there", () => {
    const harness = metronomeRig();
    applyMode(harness, "adultContinuous");
    click(harness, "aed");
    expect(inState(harness, { on: { mode: "aed" } })).toBe(true);
    expect(metronomeOf(harness).phase).toBe("compressions");
    click(harness, "pacer");
    expect(metronomeOf(harness).phase).toBe("off");
    expect(stops(harness)).toBe(1);
  });

  it("C3-CPR-017 CP20 stops the metronome at a pacer entry while the manual panel switches in", () => {
    const harness = monitoringWithMetronome();
    click(harness, "manual");
    expect(snapshotOf(harness).context.therapy.phase).toBe("entering");
    send(harness, { type: "mode.enterPacer" });
    expect(metronomeOf(harness).phase).toBe("off");
    expect(stops(harness)).toBe(1);
  });

  it("C3-MAN-053 CP20 a second metronome.stop in met.off does nothing: no second action, no second line", () => {
    const harness = metronomeRig();
    applyMode(harness, "adult30to2");
    send(harness, { type: "metronome.stop" });
    send(harness, { type: "metronome.stop" });
    expect(stops(harness)).toBe(1);
    expect(logTexts(harness).filter((text) => text === "Metronome adult off")).toHaveLength(1);
  });

  it("C3-CPR-017 the AED and Monitor keys keep the metronome", () => {
    const harness = metronomeRig();
    applyMode(harness, "child30to2");
    click(harness, "aed");
    click(harness, "monitor");
    expect(metronomeOf(harness)).toMatchObject({ phase: "compressions", mode: "child30to2" });
  });
});

describe("switch-off and switch-on", () => {
  it("C3-CPR-021 C3-PWR-027 X17 switching off stops the metronome with cprMetronome { on: false } and its line before powerChanged off", () => {
    const harness = metronomeRig();
    applyMode(harness, "adult30to2");
    harness.clock.advanceBy(PERIOD_MS * 31);
    click(harness, "on");
    click(harness, "soft4");
    const types = harness.effects.map((effect) =>
      effect.type === "sendAction" ? effect.action.type : effect.type,
    );
    expect(types.at(-1)).toBe("powerChanged");
    expect(sentPatterns(harness).at(-1)).toEqual({ on: false });
    expect(types.lastIndexOf("cprMetronome")).toBeLessThan(types.lastIndexOf("powerChanged"));
    const lineIndex = harness.effects.findIndex(
      (effect) => effect.type === "logEvent" && effect.text === "Metronome adult off",
    );
    expect(lineIndex).toBeGreaterThanOrEqual(0);
    expect(types.indexOf("logEvent", lineIndex)).toBe(lineIndex);
    expect(lineIndex).toBeLessThan(types.lastIndexOf("powerChanged"));
    expect(stops(harness)).toBe(1);
  });

  it("C3-PWR-027 C3-CPR-021 the tones and timers end with the mission: nothing sounds after the switch-off", () => {
    const harness = metronomeRig();
    applyMode(harness, "adult30to2");
    click(harness, "on");
    click(harness, "soft4");
    const tones = recordTones(harness);
    harness.clock.advanceBy(60_000);
    expect(tones).toEqual([]);
  });

  it("C3-PWR-027 a metronome that is off sends nothing at the switch-off", () => {
    const harness = metronomeRig();
    click(harness, "on");
    click(harness, "soft4");
    expect(sentPatterns(harness)).toEqual([]);
    expect(logTexts(harness).filter((text) => text.startsWith("Metronome"))).toEqual([]);
  });

  it("C3-CPR-021 C3-PWR-008 the next switch-on starts with the metronome off", () => {
    const harness = metronomeRig();
    applyMode(harness, "adult30to2");
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    click(harness, "on");
    harness.clock.advanceBy(21_100);
    expect(metronomeOf(harness)).toEqual({ phase: "off", mode: undefined, compression: 1 });
  });

  it("C3-PWR-008 C3-CPR-021 the hard off with the held On/Off key stops the metronome as well", () => {
    const harness = metronomeRig();
    applyMode(harness, "child30to2");
    send(harness, { type: "press.on" });
    harness.clock.advanceBy(8000);
    expect(inState(harness, "off")).toBe(true);
    expect(sentPatterns(harness).at(-1)).toEqual({ on: false });
    expect(metronomeOf(harness).phase).toBe("off");
  });
});

describe("the autostart", () => {
  function entryProfile(name: string): MonitorC3SetupProfile {
    const profile = Object.entries(MONITOR_C3_SETUP_PROFILES).find(([id]) => id === name)?.[1];
    if (profile === undefined) {
      throw new Error(`The built-in profile ${name} is missing`);
    }
    return profile;
  }

  it.each([
    ["adult30to2", { on: true, ratio: "30:2", patient: "adult" }],
    ["adultContinuous", { on: true, continuous: true, patient: "adult" }],
    ["child30to2", { on: true, ratio: "30:2", patient: "child" }],
    ["child15to2", { on: true, ratio: "15:2", patient: "child" }],
    ["childContinuous", { on: true, continuous: true, patient: "child" }],
  ] as const)(
    "C3-SET-113 C3-CPR-018 CP21 starts %s at the entry of manual mode with its first tone and its action",
    (autostartManual, pattern) => {
      const harness = idleRig(undefined, {
        setup: profileWith({ metronome: { autostartManual } }),
      });
      expect(metronomeOf(harness)).toMatchObject({ phase: "compressions", mode: autostartManual });
      expect(sentPatterns(harness)).toEqual([pattern]);
    },
  );

  it("C3-CPR-018 CP21 sounds the first tone when the manual panel is drawn, not at the key press", () => {
    const harness = startMachine({
      hooks: DEVICE_AREA_HOOKS,
      setup: profileWith({ metronome: { autostartManual: "adult30to2" } }),
    });
    sendPatient(harness, monitoredPatient());
    powerOn(harness);
    const tones = recordTones(harness);
    const origin = harness.clock.now();
    click(harness, "manual");
    harness.clock.advanceBy(1499);
    expect(metronomeOf(harness).phase).toBe("off");
    harness.clock.advanceBy(1);
    expect(timesOf(tones, "tone-metronome", origin)).toEqual([1500]);
    expect(logTexts(harness)).toContain("Metronome adult 30:2");
  });

  it("C3-CPR-018 C3-SET-113 starts nothing with the autostart off, which is the factory setting", () => {
    const harness = idleRig();
    expect(metronomeOf(harness).phase).toBe("off");
    expect(sentPatterns(harness)).toEqual([]);
  });

  it("C3-SET-152 C3-CPR-018 the als-training profile starts Adult 30:2 at the first manual entry", () => {
    const harness = idleRig(undefined, {
      setup: entryProfile("als-training"),
      setupProfileId: SetupProfileIdSchema.parse("als-training"),
    });
    expect(metronomeOf(harness)).toMatchObject({ phase: "compressions", mode: "adult30to2" });
    expect(sentPatterns(harness)).toEqual([{ on: true, ratio: "30:2", patient: "adult" }]);
  });

  it("C3-CPR-018 OQ-703 CP21 leaves a running metronome unchanged at the next entry of manual mode", () => {
    const harness = idleRig(undefined, {
      setup: profileWith({ metronome: { autostartManual: "adult30to2" } }),
    });
    applyMode(harness, "childContinuous");
    click(harness, "monitor");
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    expect(metronomeOf(harness)).toMatchObject({ phase: "compressions", mode: "childContinuous" });
    expect(sentPatterns(harness)).toHaveLength(2);
  });

  it("C3-CPR-018 OQ-703 CP21 starts again at the next entry of manual mode once the metronome was switched off", () => {
    const harness = idleRig(undefined, {
      setup: profileWith({ metronome: { autostartManual: "child15to2" } }),
    });
    applyMode(harness, "off");
    click(harness, "monitor");
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    expect(metronomeOf(harness)).toMatchObject({ phase: "compressions", mode: "child15to2" });
  });
});

describe("monitoring mode", () => {
  function labelOfSlot7(harness: Harness): string {
    return labelsOf(harness).at(6) ?? "";
  }

  it("C3-CPR-014 keeps the metronome running when monitoring mode is entered", () => {
    const harness = monitoringWithMetronome();
    const tones = recordTones(harness);
    const origin = harness.clock.now();
    harness.clock.advanceBy(PERIOD_MS * 3);
    expect(timesOf(tones, "tone-metronome", origin)).toEqual([600, 1200, 1800]);
  });

  it("C3-CPR-023 C3-SCR-044 softkey 7 reads Metr. off while the metronome runs and is empty otherwise", () => {
    const harness = metronomeRig();
    click(harness, "monitor");
    expect(labelOfSlot7(harness)).toBe("-");
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    applyMode(harness, "adult30to2");
    click(harness, "monitor");
    expect(labelOfSlot7(harness)).toBe("metrOff");
  });

  it("C3-CPR-023 C3-SCR-044 a press of Metr. off stops the metronome as Off does, sends the action and removes the label", () => {
    const harness = monitoringWithMetronome("child15to2");
    harness.clock.advanceBy(PERIOD_MS * 4);
    click(harness, "soft7");
    expect(metronomeOf(harness).phase).toBe("off");
    expect(sentPatterns(harness).at(-1)).toEqual({ on: false });
    expect(logTexts(harness).at(-1)).toBe("Metronome child off");
    expect(labelOfSlot7(harness)).toBe("-");
    const tones = recordTones(harness);
    harness.clock.advanceBy(10_000);
    expect(tones).toEqual([]);
  });

  it("C3-CPR-023 a press of softkey 7 does nothing while the label is empty", () => {
    const harness = monitoringRig({});
    click(harness, "soft7");
    expect(sentPatterns(harness)).toEqual([]);
    expect(metronomeOf(harness).phase).toBe("off");
  });

  it("C3-CPR-023 OQ-716 the NIBP interface owns the softkey line: softkey 7 closes it and does not stop the metronome", () => {
    const harness = monitoringWithMetronome();
    click(harness, "soft6");
    expect(snapshotOf(harness).context.nibp.ui).not.toBe("closed");
    click(harness, "soft7");
    expect(metronomeOf(harness).phase).toBe("compressions");
    expect(snapshotOf(harness).context.nibp.ui).toBe("closed");
  });

  it("C3-CPR-023 UI35 a press of Metr. off closes the open QRS menu without applying", () => {
    const harness = monitoringWithMetronome();
    click(harness, "soft1");
    expect(snapshotOf(harness).context.ui.softkeyMenu?.definition.id).toBe("qrs");
    click(harness, "soft7");
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeUndefined();
    expect(metronomeOf(harness).phase).toBe("off");
  });

  it("C3-CPR-013 C3-ECG-034 EC15 the QRS tone is silent while the metronome runs and returns with its volume when it stops", () => {
    const harness = monitoringRig({});
    harness.clock.advanceBy(10_000);
    click(harness, "soft1");
    click(harness, "soft1");
    qrsNow(harness);
    expect(toneGains(harness)).toEqual([0.4]);
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    applyMode(harness, "adult30to2");
    click(harness, "monitor");
    qrsNow(harness);
    expect(toneGains(harness)).toEqual([0.4]);
    click(harness, "soft7");
    qrsNow(harness);
    expect(toneGains(harness)).toEqual([0.4, 0.4]);
  });

  it("C3-CPR-013 C3-ECG-034 SP11 the pulse tone is silent while the metronome runs", () => {
    const harness = monitoringRig({ attachments: { ecgLeads: { set: "none", off: [] } } });
    harness.clock.advanceBy(10_000);
    click(harness, "soft1");
    click(harness, "soft1");
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    applyMode(harness, "adult30to2");
    click(harness, "monitor");
    send(harness, { type: "patient.pulseBeat", at: harness.clock.now() });
    expect(toneGains(harness)).toEqual([]);
    click(harness, "soft7");
    send(harness, { type: "patient.pulseBeat", at: harness.clock.now() });
    expect(toneGains(harness)).toEqual([0.4]);
  });

  it("C3-CPR-013 the QRS tone sounds during the ready pause, as no tone of the metronome does (met.paused is not running)", () => {
    const harness = monitoringRig({ attachments: { pads: true } });
    harness.clock.advanceBy(10_000);
    click(harness, "soft1");
    click(harness, "soft1");
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    applyMode(harness, "adult30to2");
    click(harness, "charge");
    harness.clock.advanceBy(5300);
    expect(metronomeOf(harness).phase).toBe("paused");
    qrsNow(harness);
    expect(toneGains(harness)).toEqual([0.4]);
  });

  it("C3-CPR-013 keeps the QRS tone off when the QRS volume is off, whatever the metronome does", () => {
    const harness = monitoringWithMetronome();
    click(harness, "soft7");
    qrsNow(harness);
    expect(toneGains(harness)).toEqual([]);
    rotate(harness, 1, 0);
  });
});
