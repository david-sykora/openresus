import { describe, expect, it } from "vitest";

import { LINE_KEYS, TECHNICAL_KEYS } from "../messages/message-keys.js";
import { MANUAL_ENTRY_MS } from "../therapy/therapy-times.js";
import {
  BOOT_MS,
  SHORT_BOOT_MS,
  click,
  dialPress,
  effectsOfType,
  inState,
  powerOn,
  press,
  profileWith,
  release,
  rotate,
  send,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { KEY_NAMES } from "./keys.js";
import { ledsOf } from "./selectors/leds.js";

import type { Harness } from "./harness.test-support.js";

describe("switching on", () => {
  it.each([
    ["C3-CTL-010", "on", "monitoring"],
    ["C3-CTL-013", "aed", "aed"],
    ["C3-CTL-014", "manual", "manual"],
  ] as const)(
    "%s switches the device on with the %s key into %s mode while it is off",
    (_id, key, mode) => {
      const harness = startMachine();
      click(harness, key);
      expect(inState(harness, "booting")).toBe(true);
      harness.clock.advanceBy(BOOT_MS);
      expect(snapshotOf(harness).context.mode).toBe(mode);
    },
  );

  it("C3-CTL-012 holding On/Off for 8 s switches off without a prompt in every powered state, the start-up included", () => {
    const booting = startMachine();
    click(booting, "on");
    press(booting, "on");
    booting.clock.advanceBy(8000);
    expect(snapshotOf(booting).value).toBe("off");
    const on = startMachine();
    powerOn(on);
    press(on, "on");
    on.clock.advanceBy(8000);
    expect(snapshotOf(on).value).toBe("off");
    expect(on.actions.at(-1)).toMatchObject({ type: "powerChanged", on: false });
  });

  it("C3-CTL-056 lets the start-up pattern override the other LED rules while the power LED keeps following mains", () => {
    const harness = startMachine();
    click(harness, "on");
    harness.clock.advanceBy(900);
    send(harness, { type: "server.setMains", on: true });
    expect(ledsOf(snapshotOf(harness))).toEqual({
      operating: "lit",
      power: "green",
      jogdial: "off",
    });
    harness.clock.advanceBy(100);
    expect(ledsOf(snapshotOf(harness)).operating).toBe("off");
    expect(ledsOf(snapshotOf(harness)).power).toBe("green");
  });

  it("C3-PWR-001 C3-CTL-010 PW01 switches on with On/Off and starts in monitoring mode after the start-up", () => {
    const harness = startMachine();
    expect(snapshotOf(harness).value).toBe("off");
    press(harness, "on");
    expect(inState(harness, { booting: "dark" })).toBe(true);
    release(harness, "on");
    harness.clock.advanceBy(BOOT_MS);
    expect(inState(harness, { on: { mode: "monitoring" } })).toBe(true);
    expect(snapshotOf(harness).context.startMode).toBe("monitoring");
  });

  it("C3-PWR-002 C3-CTL-013 PW02 switches on with AED and starts in AED mode after the shortened start-up", () => {
    const harness = startMachine();
    click(harness, "aed");
    harness.clock.advanceBy(SHORT_BOOT_MS - 1);
    expect(inState(harness, "booting")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inState(harness, { on: { mode: "aed" } })).toBe(true);
  });

  it("C3-PWR-002 C3-CTL-014 PW03 switches on with Manual and starts in manual mode after the shortened start-up", () => {
    const harness = startMachine();
    click(harness, "manual");
    harness.clock.advanceBy(SHORT_BOOT_MS);
    expect(inState(harness, { on: { mode: "manual" } })).toBe(true);
    expect(snapshotOf(harness).context.therapy.phase).toBe("entering");
    harness.clock.advanceBy(MANUAL_ENTRY_MS);
    expect(snapshotOf(harness).context.therapy.phase).toBe("idle");
  });

  it("C3-PWR-007 sends powerChanged on at the key press, before the start-up, with the session time", () => {
    const harness = startMachine();
    harness.clock.advanceBy(1234);
    press(harness, "on");
    expect(harness.actions).toEqual([{ type: "powerChanged", on: true, at: 1234 }]);
    harness.clock.advanceBy(BOOT_MS);
    expect(harness.actions).toHaveLength(1);
  });

  it("C3-PWR-020 follows the key that switched the device on: On/Off monitoring, AED aed, Manual manual", () => {
    for (const [key, mode] of [
      ["on", "monitoring"],
      ["aed", "aed"],
      ["manual", "manual"],
    ] as const) {
      const harness = startMachine();
      powerOn(harness, key);
      expect(snapshotOf(harness).context.mode).toBe(mode);
      expect(snapshotOf(harness).context.startMode).toBe(mode);
    }
  });
});

describe("a switched-off device", () => {
  it.each(KEY_NAMES.filter((key) => !["on", "aed", "manual"].includes(key)))(
    "C3-PWR-003 C3-CTL-015 C3-CTL-032 the %s key has no effect while off: no state change, no effect, no timer",
    (key) => {
      const harness = startMachine();
      press(harness, key);
      release(harness, key);
      expect(snapshotOf(harness).value).toBe("off");
      expect(harness.effects).toEqual([]);
      expect(harness.clock.pendingTimerCount()).toBe(0);
    },
  );

  it("C3-PWR-003 C3-CTL-015 the jog dial has no effect while off", () => {
    const harness = startMachine();
    rotate(harness, 1);
    rotate(harness, -1);
    dialPress(harness);
    expect(snapshotOf(harness).value).toBe("off");
    expect(harness.effects).toEqual([]);
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });

  it("C3-CTL-015 starts no timer on the clock before the first key press", () => {
    const harness = startMachine();
    harness.clock.advanceBy(60_000);
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });
});

describe("during the start-up", () => {
  it.each(KEY_NAMES.filter((key) => key !== "on"))(
    "C3-PWR-012 C3-CTL-015 PW12 the %s key has no effect during the start-up",
    (key) => {
      const harness = startMachine();
      click(harness, "on");
      harness.clock.advanceBy(5000);
      const before = snapshotOf(harness).value;
      click(harness, key);
      expect(snapshotOf(harness).value).toEqual(before);
      expect(harness.actions).toHaveLength(1);
    },
  );

  it("C3-PWR-012 PW12 neither the jog dial nor a short On/Off press has an effect during the start-up", () => {
    const harness = startMachine();
    click(harness, "on");
    rotate(harness, 1);
    dialPress(harness);
    click(harness, "on");
    expect(inState(harness, { booting: "dark" })).toBe(true);
    harness.clock.advanceBy(BOOT_MS);
    expect(inState(harness, "on")).toBe(true);
  });

  it("C3-PWR-013 PW13 the press that switched the device on does not count for the 8 s hard off", () => {
    const harness = startMachine();
    press(harness, "on");
    harness.clock.advanceBy(8000);
    expect(inState(harness, "booting")).toBe(true);
    release(harness, "on");
    expect(inState(harness, "booting")).toBe(true);
  });

  it("C3-PWR-013 C3-CTL-012 PW14 a new On/Off press held 8 s switches off at once during the start-up", () => {
    const harness = startMachine();
    click(harness, "on");
    harness.clock.advanceBy(2000);
    press(harness, "on");
    harness.clock.advanceBy(7999);
    expect(inState(harness, "booting")).toBe(true);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).value).toBe("off");
    expect(harness.actions.at(-1)).toEqual({ type: "powerChanged", on: false, at: 10_000 });
  });

  it("C3-PWR-013 PW42 a release before the 8 s stops the hold, so a short press does nothing", () => {
    const harness = startMachine();
    click(harness, "on");
    press(harness, "on");
    harness.clock.advanceBy(7999);
    release(harness, "on");
    harness.clock.advanceBy(10_000);
    expect(inState(harness, "booting")).toBe(true);
  });
});

describe("switching off hard", () => {
  it("C3-PWR-030 C3-CTL-012 PW14 holding On/Off for 8 s switches off without the prompt or the shutdown image", () => {
    const harness = startMachine();
    powerOn(harness);
    press(harness, "on");
    expect(inState(harness, { on: { prompt: { offPrompt: "normal" } } })).toBe(true);
    harness.clock.advanceBy(7999);
    expect(inState(harness, "on")).toBe(true);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).value).toBe("off");
    expect(harness.actions.at(-1)).toMatchObject({ type: "powerChanged", on: false });
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });

  it("C3-PWR-030 PW14 switches off from the code entry", () => {
    const harness = startMachine({
      setup: profileWith({ access: { manualDefibCodeRequired: true } }),
    });
    powerOn(harness);
    click(harness, "manual");
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" } } })).toBe(true);
    press(harness, "on");
    expect(inState(harness, { on: { prompt: { offPrompt: "normal" } } })).toBe(true);
    harness.clock.advanceBy(8000);
    expect(snapshotOf(harness).value).toBe("off");
  });

  it("C3-PWR-030 PW14 switches off from the power-down count and PW13 only arms the hold there", () => {
    const harness = startMachine();
    powerOn(harness);
    for (const slot of [1, 2, 3] as const) {
      send(harness, { type: "server.setBattery", slot, levelPercent: 0 });
    }
    expect(inState(harness, { on: { prompt: "powerDown" } })).toBe(true);
    press(harness, "on");
    expect(inState(harness, { on: { prompt: "powerDown" } })).toBe(true);
    harness.clock.advanceBy(8000);
    expect(snapshotOf(harness).value).toBe("off");
  });

  it("C3-PWR-030 PW23 an 8 s hold during the shutdown image has no effect", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    click(harness, "soft4");
    expect(inState(harness, "shuttingDown")).toBe(true);
    press(harness, "on");
    harness.clock.advanceBy(5000);
    expect(inState(harness, "shuttingDown")).toBe(true);
  });

  it("C3-PWR-027 C3-SND-020 PW14 stops tones and voice, clears the messages and sends powerChanged last", () => {
    const harness = startMachine();
    powerOn(harness);
    press(harness, "on");
    harness.clock.advanceBy(7000);
    send(harness, { type: "sound.tone", id: "tone-ready" });
    send(harness, { type: "sound.voice", id: "voice-press-analyse", delayMs: 0 });
    send(harness, { type: "msg.add", key: "notImplemented" });
    harness.effects.length = 0;
    harness.clock.advanceBy(1000);
    expect(snapshotOf(harness).value).toBe("off");
    const types = harness.effects.map((effect) => effect.type);
    expect(types.at(-1)).toBe("sendAction");
    expect(types.slice(0, -1).every((type) => type === "stopTone" || type === "stopVoice")).toBe(
      true,
    );
    expect(effectsOfType(harness, "stopTone").map((effect) => effect.id)).toContain("tone-ready");
    expect(effectsOfType(harness, "stopVoice").map((effect) => effect.id)).toEqual([
      "voice-press-analyse",
    ]);
    expect(snapshotOf(harness).context.messages.line).toEqual([]);
  });

  it("C3-PWR-027 stops every timer of the mission when the device switches off", () => {
    const harness = startMachine();
    powerOn(harness);
    press(harness, "on");
    send(harness, { type: "press.monitor" });
    send(harness, { type: "msg.add", key: "notImplemented" });
    harness.clock.advanceBy(8000);
    expect(snapshotOf(harness).value).toBe("off");
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });
});

describe("switching off with a lost supply", () => {
  it("C3-PWR-048 PW28 goes dark at once when the supply is lost during the power-down count, whichever region takes the change", () => {
    const harness = startMachine();
    powerOn(harness);
    for (const slot of [1, 2, 3] as const) {
      send(harness, { type: "server.setBattery", slot, levelPercent: 0 });
    }
    expect(inState(harness, { on: { prompt: "powerDown" } })).toBe(true);
    for (const slot of [1, 2, 3] as const) {
      send(harness, { type: "server.setBattery", slot, levelPercent: "absent" });
    }
    expect(snapshotOf(harness).value).toBe("off");
    expect(harness.actions.at(-1)).toMatchObject({ type: "powerChanged", on: false });
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });

  it("C3-PWR-048 PW28 goes dark at once when mains is switched off without a battery during the Power off? prompt and the code entry", () => {
    for (const open of [
      (harness: Harness): void => {
        click(harness, "on");
      },
      (harness: Harness): void => {
        click(harness, "manual");
      },
    ]) {
      const harness = startMachine({
        setup: profileWith({
          access: { manualDefibCodeRequired: true },
          simulation: {
            battery1: { kind: "absent" },
            battery2: { kind: "absent" },
            battery3: { kind: "absent" },
            mains: true,
          },
        }),
      });
      powerOn(harness);
      open(harness);
      expect(inState(harness, { on: { prompt: "none" } })).toBe(false);
      send(harness, { type: "server.setMains", on: false });
      expect(snapshotOf(harness).value).toBe("off");
      expect(harness.actions.at(-1)).toMatchObject({ type: "powerChanged", on: false });
    }
  });

  it("C3-PWR-048 PW28 goes dark at once, without the shutdown image, when the last battery is removed without mains", () => {
    const harness = startMachine();
    powerOn(harness);
    for (const slot of [1, 2, 3] as const) {
      send(harness, { type: "server.setBattery", slot, levelPercent: "absent" });
    }
    expect(snapshotOf(harness).value).toBe("off");
    expect(harness.actions.at(-1)).toMatchObject({ type: "powerChanged", on: false });
  });

  it("C3-PWR-048 PW28 goes dark at once during the start-up when the supply is lost", () => {
    const harness = startMachine();
    click(harness, "on");
    harness.clock.advanceBy(4000);
    for (const slot of [1, 2, 3] as const) {
      send(harness, { type: "server.setBattery", slot, levelPercent: "absent" });
    }
    expect(snapshotOf(harness).value).toBe("off");
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });

  it("C3-PWR-048 PW28 mains switched off without a battery goes dark at once", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: {
          battery1: { kind: "absent" },
          battery2: { kind: "absent" },
          battery3: { kind: "absent" },
          mains: true,
        },
      }),
    });
    powerOn(harness);
    expect(inState(harness, "on")).toBe(true);
    send(harness, { type: "server.setMains", on: false });
    expect(snapshotOf(harness).value).toBe("off");
  });
});

describe("what is not simulated", () => {
  it("C3-PWR-090 C3-PWR-092 C3-PWR-093 C3-PWR-094 shows no Demo mode, no module message, no configuration message and no daily-check screen", () => {
    const harness = startMachine();
    powerOn(harness);
    const absent = /demo|module|adHoc|pairing|settings|configuration|codeChanged|daily/iu;
    expect([...TECHNICAL_KEYS, ...LINE_KEYS].filter((key) => absent.test(key))).toEqual([]);
    expect(inState(harness, "on")).toBe(true);
  });

  it("C3-PWR-092 has no key for the separate switching of modules: the front panel keys are the 20 of the machine", () => {
    expect(KEY_NAMES).toHaveLength(20);
    expect(KEY_NAMES.filter((key) => /module|radio|pair/u.test(key))).toEqual([]);
  });

  it("C3-PWR-048 PW28 goes dark at once when the supply is lost during the shutdown image, without a second powerChanged", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    click(harness, "soft4");
    const sent = harness.actions.length;
    for (const slot of [1, 2, 3] as const) {
      send(harness, { type: "server.setBattery", slot, levelPercent: "absent" });
    }
    expect(snapshotOf(harness).value).toBe("off");
    expect(harness.actions).toHaveLength(sent);
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });

  it("C3-PWR-080 offers no login and no operator state: the user level is DEFAULT whatever the keys do", () => {
    const harness = startMachine();
    powerOn(harness);
    for (const key of ["back", "home", "event", "browser", "alarm"] as const) {
      click(harness, key);
    }
    send(harness, { type: "dial.press" });
    expect(
      Object.keys(snapshotOf(harness).context).filter((name) =>
        /login|operator|level/iu.test(name),
      ),
    ).toEqual([]);
  });

  it("C3-PWR-083 allows patient use at user level DEFAULT: every mode is usable without a login", () => {
    const harness = startMachine();
    powerOn(harness);
    for (const [key, mode] of [
      ["aed", "aed"],
      ["manual", "manual"],
      ["pacer", "pacer"],
      ["monitor", "monitoring"],
    ] as const) {
      click(harness, key);
      expect(snapshotOf(harness).context.mode).toBe(mode);
      harness.clock.advanceBy(MANUAL_ENTRY_MS);
    }
  });

  it("C3-PWR-093 never shows a message of the configuration functions: they are replaced by the setup profile", () => {
    const absent = /configuration|newCode|settings/iu;
    expect([...TECHNICAL_KEYS, ...LINE_KEYS].filter((key) => absent.test(key))).toEqual([]);
  });

  it("C3-PWR-094 simulates no daily check beyond the self-test of the switch-on: after the start-up the machine is on and nothing else runs", () => {
    const harness = startMachine();
    powerOn(harness);
    harness.clock.advanceBy(120_000);
    expect(snapshotOf(harness).context.messages).toEqual({ technical: [], line: [], counter: 0 });
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
  });
});
