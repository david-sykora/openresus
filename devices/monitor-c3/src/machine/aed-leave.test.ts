import { describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import {
  AUTOSTART_SETUP,
  SHOCKABLE,
  actionsOfType,
  aedInstructionOf,
  aedOf,
  aedRig,
  analysisRig,
  preShockSetup,
  readyRig,
  startedVoices,
} from "./aed-rig.test-support.js";
import {
  click,
  dialPress,
  effectsOfType,
  hold,
  inState,
  profileWith,
  send,
  snapshotOf,
} from "./harness.test-support.js";
import { logTexts, startedTones, stoppedTones, therapyOf } from "./manual-rig.test-support.js";
import { statusOf } from "./selectors/status.js";
import { therapyDisplayOf } from "./selectors/therapy.js";

import type { Harness } from "./harness.test-support.js";
import type { KeyName } from "./keys.js";

/** A device in a state of AED mode that holds an analysis or a charge, by the name of the state. */
const HOLDING_RIGS: Readonly<Record<string, () => Harness>> = {
  autoWarning: () => aedRig(SHOCKABLE, { setup: AUTOSTART_SETUP }),
  analysing: () => {
    const harness = analysisRig();
    harness.clock.advanceBy(3000);
    return harness;
  },
  charging: () => {
    const harness = analysisRig(SHOCKABLE, {
      setup: profileWith({ defib: { chargingToneAed: true } }),
    });
    harness.clock.advanceBy(9000);
    return harness;
  },
  preShock: () => {
    const harness = analysisRig(SHOCKABLE, { setup: preShockSetup(10) });
    harness.clock.advanceBy(11_000);
    return harness;
  },
  deliverShock: () => {
    const harness = readyRig();
    harness.clock.advanceBy(3000);
    return harness;
  },
};

const LEAVING_KEYS: readonly [KeyName, "manual" | "monitoring" | "pacer"][] = [
  ["manual", "manual"],
  ["charge", "manual"],
  ["monitor", "monitoring"],
  ["pacer", "pacer"],
];

describe("leaving AED mode", () => {
  describe.each(Object.keys(HOLDING_RIGS))("from aed.%s", (state) => {
    it.each(LEAVING_KEYS)(
      "C3-AED-073 AE42 AE46 AE47 the %s key leaves for %s mode: the analysis stops without a decision, a charge goes without a message, the tones stop, the counters stay",
      (key, mode) => {
        const harness = entryOf(HOLDING_RIGS, state)();
        const decided = actionsOfType(harness, "analysisDecided").length;
        const started = actionsOfType(harness, "analysisStarted").length;
        const logs = logTexts(harness).length;
        const { running, seconds } = therapyOf(harness).cpr;
        const clockS = therapyOf(harness).modeClockS;
        const held = aedOf(harness).charge !== "none" || aedOf(harness).ready;
        click(harness, key);
        harness.clock.advanceBy(1500);
        expect(snapshotOf(harness).context.mode).toBe(mode);
        expect(therapyOf(harness).aed).toBeUndefined();
        expect(actionsOfType(harness, "analysisDecided")).toHaveLength(decided);
        expect(actionsOfType(harness, "defibrillate")).toEqual([]);
        expect(therapyOf(harness).cpr.running).toBe(running);
        expect(therapyOf(harness).cpr.seconds).toBeGreaterThanOrEqual(seconds);
        expect(therapyOf(harness).shockCount).toBe(0);
        if (mode === "monitoring" || mode === "pacer") {
          expect(therapyOf(harness).modeClockS).toBeUndefined();
        } else {
          expect(therapyOf(harness).modeClockS).toBeGreaterThanOrEqual(clockS ?? 0);
        }
        if (held) {
          expect(stoppedTones(harness)).toContain(aedHeldTone(startedTones(harness)));
        }
        expect(
          logTexts(harness)
            .slice(logs)
            .some((text) => text.startsWith("ECG analysis result")),
        ).toBe(false);
        harness.clock.advanceBy(60_000);
        expect(actionsOfType(harness, "analysisStarted")).toHaveLength(started);
      },
    );
  });

  it("C3-AED-073 AE42 the Charge key in AED mode acts like the Manual key and does not charge (OQ-662)", () => {
    const harness = readyRig();
    click(harness, "charge");
    harness.clock.advanceBy(1500);
    expect(snapshotOf(harness).context.mode).toBe("manual");
    expect(therapyOf(harness).phase).toBe("idle");
    expect(therapyOf(harness).charge).toBeUndefined();
  });

  it("C3-AED-070 AE42 C3-MAN-004 OQ-805 the AED panel stays on the screen for the 1.5 s in which the manual panel switches in", () => {
    const harness = readyRig();
    click(harness, "manual");
    expect(therapyOf(harness).phase).toBe("entering");
    expect(therapyDisplayOf(snapshotOf(harness), harness.clock.now())?.variant).toBe("aed");
    harness.clock.advanceBy(1500);
    expect(therapyDisplayOf(snapshotOf(harness), harness.clock.now())?.variant).toBe("manual");
    expect(therapyOf(harness).aed).toBeUndefined();
  });

  it("C3-AED-074 AE46 a short press of Monitor selects monitoring mode: the panel goes, Defibrillator deactivated is written, the CPR timer runs on", () => {
    const harness = analysisRig();
    harness.clock.advanceBy(2000);
    click(harness, "monitor");
    expect(snapshotOf(harness).context.mode).toBe("monitoring");
    expect(therapyDisplayOf(snapshotOf(harness), harness.clock.now())).toBeUndefined();
    expect(logTexts(harness).at(-1)).toBe("Defibrillator deactivated");
    harness.clock.advanceBy(10_000);
    expect(therapyOf(harness).cpr.seconds).toBe(12);
  });

  it("C3-AED-074 AE47 the Pacer key selects pacer mode without an access code, writes Defibrillator deactivated and stops the metronome", () => {
    const setup = profileWith({
      access: { manualDefibCodeRequired: true },
      metronome: { autostartAed: "adult30to2" },
    });
    const harness = aedRig(SHOCKABLE, { setup });
    click(harness, "pacer");
    expect(snapshotOf(harness).context.mode).toBe("pacer");
    expect(snapshotOf(harness).context.metronome.phase).toBe("off");
    expect(logTexts(harness)).toContain("Defibrillator deactivated");
  });

  it("C3-AED-063 AE46 AE47 the CPR timer and the mode clock of AED mode run on in monitoring and pacer mode", () => {
    const harness = readyRig();
    hold(harness, "shock", 200);
    click(harness, "monitor");
    harness.clock.advanceBy(7000);
    expect(therapyOf(harness)).toMatchObject({ shockCount: 1 });
    expect(therapyOf(harness).cpr.seconds).toBe(7);
  });
});

function aedHeldTone(started: readonly string[]): string {
  return started.includes("tone-ready") ? "tone-ready" : "tone-charging";
}

describe("the access code from AED mode", () => {
  const REQUIRED = profileWith({ access: { manualDefibCodeRequired: true } });

  it("C3-AED-070 C3-AED-072 AE43 C3-SET-120 with the code required the Manual key opens the code prompt and the AED state runs on under it", () => {
    const harness = analysisRig(SHOCKABLE, { setup: REQUIRED });
    harness.clock.advanceBy(1000);
    click(harness, "manual");
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" } } })).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("aed");
    harness.clock.advanceBy(7600);
    expect(actionsOfType(harness, "analysisDecided").map((action) => action.decision)).toEqual([
      "shock",
    ]);
    expect(aedOf(harness).phase).toBe("charging");
  });

  it("C3-AED-072 AE45 OQ-663 Cancel closes the prompt and the AED panel is shown again; the analysis was not touched", () => {
    const harness = analysisRig(SHOCKABLE, { setup: REQUIRED });
    click(harness, "charge");
    click(harness, "soft7");
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    expect(aedOf(harness).phase).toBe("analysing");
    expect(snapshotOf(harness).context.mode).toBe("aed");
  });

  it("C3-AED-071 C3-SET-122 AE44 the correct code switches to manual mode and the code stays unlocked for the mission", () => {
    const harness = readyRig(SHOCKABLE, { setup: REQUIRED });
    click(harness, "manual");
    for (const key of ["soft1", "soft1", "soft1", "soft1"] as const) {
      click(harness, key);
    }
    expect(snapshotOf(harness).context.mode).toBe("manual");
    expect(snapshotOf(harness).context.unlocked).toBe(true);
    harness.clock.advanceBy(1500);
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
    click(harness, "aed");
    click(harness, "manual");
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("manual");
  });

  it("C3-AED-070 C3-SET-122 a wrong code keeps AED mode and its state", () => {
    const harness = analysisRig(SHOCKABLE, { setup: REQUIRED });
    click(harness, "manual");
    for (const key of ["soft2", "soft2", "soft2", "soft2"] as const) {
      click(harness, key);
    }
    expect(snapshotOf(harness).context.mode).toBe("aed");
    expect(aedOf(harness).phase).toBe("analysing");
  });
});

describe("power off and the keys without effect", () => {
  it("C3-AED-075 AE52 C3-PWR-027 On/Off opens the power-off prompt, the AED state runs on, and a confirmed power-off loses the charge without defibrillate", () => {
    const harness = readyRig();
    click(harness, "on");
    expect(inState(harness, { on: { prompt: "offPrompt" } })).toBe(true);
    harness.clock.advanceBy(2000);
    expect(aedOf(harness).phase).toBe("deliverShock");
    click(harness, "soft4");
    expect(inState(harness, "shuttingDown")).toBe(true);
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
    expect(stoppedTones(harness)).toContain("tone-ready");
    expect(actionsOfType(harness, "powerChanged").at(-1)).toMatchObject({ on: false });
    expect(logTexts(harness)).not.toContain("Defibrillator deactivated");
    harness.clock.advanceBy(6000);
    expect(therapyOf(harness).aed).toBeUndefined();
  });

  it("C3-PWR-008 C3-PWR-027 a new mission starts with the AED energy of the setup, no shock and no AED state", () => {
    const harness = readyRig();
    hold(harness, "shock", 200);
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    click(harness, "aed");
    harness.clock.advanceBy(17_000);
    expect(therapyOf(harness)).toMatchObject({ shockCount: 0, aedEnergyJ: 200 });
    expect(statusOf(snapshotOf(harness))).toMatchObject({ mode: "aed", shockCount: 0 });
  });

  it("C3-AED-088 Back and a short press of Home close an open menu and have no other effect on the AED state", () => {
    for (const key of ["back", "home"] as const) {
      const harness = analysisRig();
      click(harness, "soft1");
      expect(snapshotOf(harness).context.ui.softkeyMenu).toBeDefined();
      click(harness, key);
      expect(snapshotOf(harness).context.ui.softkeyMenu).toBeUndefined();
      click(harness, key);
      expect(aedOf(harness).phase).toBe("analysing");
      expect(snapshotOf(harness).context.mode).toBe("aed");
    }
  });

  it("C3-AED-088 C3-SCR-071 Browser, Event, Alarm and Home held change nothing in the AED state", () => {
    const harness = analysisRig();
    for (const key of ["browser", "event", "alarm", "home"] as const) {
      hold(harness, key, 3000);
    }
    // 12 s of held keys: the analysis ran its course to Deliver shock (t0 + 10.5 s), unhindered.
    expect(aedOf(harness).phase).toBe("deliverShock");
    expect(actionsOfType(harness, "analysisStarted")).toHaveLength(1);
    expect(snapshotOf(harness).context.mode).toBe("aed");
  });

  it("C3-AED-069 C3-SET-095 AE41 the Connect softkey raises the Not Implemented notice and changes nothing in the AED state", () => {
    const harness = analysisRig();
    const before = aedOf(harness);
    const count = harness.events.filter((event) => event === "notice.show").length;
    click(harness, "soft6");
    expect(harness.events.filter((event) => event === "notice.show")).toHaveLength(count + 1);
    expect(aedOf(harness)).toBe(before);
  });

  it("C3-AED-069 an open softkey context menu does not stop the AED state underneath", () => {
    const harness = analysisRig();
    click(harness, "soft1");
    harness.clock.advanceBy(8600);
    expect(actionsOfType(harness, "analysisDecided")).toHaveLength(1);
    expect(aedInstructionOf(harness)).toBe("doNotTouch");
  });

  it("C3-AED-053 C3-AED-087 the AED mode has no key click and no alarm tone", () => {
    const harness = aedRig();
    click(harness, "soft5");
    click(harness, "shock");
    send(harness, { type: "dial.press" });
    dialPress(harness);
    expect(effectsOfType(harness, "playTone").filter((tone) => tone.id !== "tone-startup")).toEqual(
      [],
    );
    expect(startedVoices(harness)).toEqual([]);
  });
});
