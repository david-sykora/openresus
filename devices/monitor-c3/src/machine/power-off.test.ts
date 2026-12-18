import { describe, expect, it } from "vitest";

import {
  click,
  dialPress,
  effectsOfType,
  hold,
  inState,
  lineKeys,
  powerOn,
  press,
  release,
  rotate,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { TEST_HOOKS } from "./hooks.test-support.js";
import { runningRig } from "./pacer-rig.test-support.js";
import { ledsOf } from "./selectors/leds.js";
import { messageLineOf } from "./selectors/message-line.js";
import { screenOf } from "./selectors/screen.js";
import { softkeyLineOf } from "./selectors/softkeys.js";

import type { Harness } from "./harness.test-support.js";

function promptLabels(harness: Harness): readonly string[] {
  return softkeyLineOf(snapshotOf(harness)).labels.map((label) =>
    label.kind === "text" ? label.textKey.slice(label.textKey.lastIndexOf(".") + 1) : "-",
  );
}

describe("the Power off? prompt", () => {
  it("C3-CTL-011 the On/Off key while on opens the prompt at the press, with the softkeys OK and Cancel", () => {
    const harness = startMachine();
    powerOn(harness);
    press(harness, "on");
    expect(lineKeys(harness)).toEqual(["powerOff"]);
    expect(promptLabels(harness)).toEqual(["-", "-", "-", "ok", "-", "-", "cancel"]);
  });

  it("C3-MSG-006 relabels the softkeys while a prompt is shown: its answers show, every other slot is blank", () => {
    const harness = startMachine({ hooks: TEST_HOOKS });
    powerOn(harness);
    expect(
      softkeyLineOf(snapshotOf(harness)).labels.filter((label) => label.kind === "blank"),
    ).toHaveLength(1);
    click(harness, "on");
    expect(
      softkeyLineOf(snapshotOf(harness)).labels.filter((label) => label.kind === "blank"),
    ).toHaveLength(5);
  });

  it("C3-PWR-032 shows no upload screen and no Switch off pacer? - Upload missions? prompt when the device switches off", () => {
    const harness = runningRig();
    click(harness, "on");
    click(harness, "soft4");
    expect(lineKeys(harness)).toEqual([]);
    expect(screenOf(snapshotOf(harness)).textKeys).toEqual(["device.monitorC3.msg.shutdown"]);
  });

  it("C3-PWR-022 C3-CTL-011 PW15 opens at the press, in the message line in question style, in every mode", () => {
    for (const key of ["on", "aed", "manual"] as const) {
      const harness = startMachine();
      powerOn(harness, key);
      press(harness, "on");
      expect(inState(harness, { on: { prompt: { offPrompt: "normal" } } })).toBe(true);
      expect(messageLineOf(snapshotOf(harness))?.item).toMatchObject({
        textKey: "device.monitorC3.msg.powerOff",
        style: "question",
      });
      expect(inState(harness, "on")).toBe(true);
    }
  });

  it("C3-PWR-022 C3-PWR-023 C3-MSG-006 PW15 gives the softkeys blank, blank, blank, OK, blank, blank, Cancel", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    expect(softkeyLineOf(snapshotOf(harness)).owner).toBe("offPrompt");
    expect(promptLabels(harness)).toEqual(["-", "-", "-", "ok", "-", "-", "cancel"]);
  });

  it("C3-PWR-024 leaves softkey 1 blank, as mission upload is not simulated (OQ-546)", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    expect(softkeyLineOf(snapshotOf(harness)).labels[0]).toEqual({ kind: "blank" });
  });

  it("C3-PWR-025 PW17 removes the prompt after 10 s without an answer and the device stays on", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    harness.clock.advanceBy(9999);
    expect(lineKeys(harness)).toEqual(["powerOff"]);
    harness.clock.advanceBy(1);
    expect(lineKeys(harness)).toEqual([]);
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    expect(inState(harness, "on")).toBe(true);
  });

  it("C3-PWR-023 PW17 Cancel removes the prompt and the device stays on with the softkeys of the mode", () => {
    const harness = startMachine({ hooks: TEST_HOOKS });
    powerOn(harness);
    click(harness, "on");
    click(harness, "soft7");
    expect(lineKeys(harness)).toEqual([]);
    expect(softkeyLineOf(snapshotOf(harness)).owner).toBe("mode");
    expect(inState(harness, "on")).toBe(true);
  });

  it("C3-PWR-025 PW17 stops the 10 s timer when the prompt is answered", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    click(harness, "soft7");
    click(harness, "on");
    harness.clock.advanceBy(9999);
    expect(lineKeys(harness)).toEqual(["powerOff"]);
  });

  it("C3-PWR-023 blank softkeys of the prompt have no effect", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    for (const key of ["soft1", "soft2", "soft3", "soft5", "soft6"] as const) {
      click(harness, key);
    }
    expect(lineKeys(harness)).toEqual(["powerOff"]);
  });
});

describe("OK and the shutdown image", () => {
  it("C3-PWR-026 PW18 OK shows the shutdown image for 6 s, then the screen goes dark", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    click(harness, "soft4");
    expect(inState(harness, "shuttingDown")).toBe(true);
    expect(screenOf(snapshotOf(harness)).name).toBe("shutdown");
    expect(screenOf(snapshotOf(harness)).textKeys).toEqual(["device.monitorC3.msg.shutdown"]);
    expect(ledsOf(snapshotOf(harness)).operating).toBe("lit");
    harness.clock.advanceBy(5999);
    expect(screenOf(snapshotOf(harness)).name).toBe("shutdown");
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).value).toBe("off");
    expect(screenOf(snapshotOf(harness)).name).toBe("dark");
    expect(ledsOf(snapshotOf(harness)).operating).toBe("off");
  });

  it("C3-PWR-026 PW23 every key, softkey and the jog dial have no effect during the shutdown image", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    click(harness, "soft4");
    for (const key of [
      "on",
      "aed",
      "manual",
      "charge",
      "shock",
      "soft1",
      "soft7",
      "back",
      "home",
    ] as const) {
      click(harness, key);
    }
    rotate(harness, 1);
    dialPress(harness);
    expect(inState(harness, "shuttingDown")).toBe(true);
    harness.clock.advanceBy(6000);
    expect(snapshotOf(harness).value).toBe("off");
  });

  it("C3-PWR-027 C3-PWR-026 PW18 sends powerChanged off at OK, after the stop actions, not again at the end", () => {
    const harness = startMachine();
    powerOn(harness);
    harness.effects.length = 0;
    click(harness, "on");
    click(harness, "soft4");
    const kinds = harness.effects.map((effect) => effect.type);
    expect(kinds.at(-1)).toBe("sendAction");
    expect(effectsOfType(harness, "stopTone").length).toBeGreaterThan(0);
    harness.clock.advanceBy(6000);
    expect(harness.actions.filter((action) => !("on" in action) || !action.on)).toHaveLength(1);
  });

  it("C3-PWR-065 reports powered until the end of the shutdown image", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(5999);
    expect(snapshotOf(harness).matches("off")).toBe(false);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).matches("off")).toBe(true);
  });

  it("C3-PWR-031 C3-PWR-032 never shows Check modules or an upload prompt", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    expect(promptLabels(harness)).not.toContain("now");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    const keys: readonly string[] = [
      ...snapshotOf(harness).context.messages.technical.map((entry) => entry.key),
      ...lineKeys(harness),
    ];
    expect(keys).toEqual([]);
  });
});

describe("the prompt takes the other inputs", () => {
  it("C3-PWR-029 PW19 Back and Home remove the prompt and nothing else happens", () => {
    for (const key of ["back", "home"] as const) {
      const harness = startMachine({ hooks: TEST_HOOKS });
      powerOn(harness);
      rotate(harness, 1);
      click(harness, "on");
      click(harness, key);
      expect(lineKeys(harness)).toEqual([]);
      expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
      expect(inState(harness, { on: { mode: "monitoring" } })).toBe(true);
    }
  });

  it("C3-PWR-029 PW20 the jog dial removes the prompt as Cancel and then acts", () => {
    const harness = startMachine({ hooks: TEST_HOOKS });
    powerOn(harness);
    click(harness, "on");
    rotate(harness, 1);
    expect(lineKeys(harness)).toEqual([]);
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
  });

  it("C3-PWR-029 PW20 another key removes the prompt as Cancel and then performs its normal function", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    click(harness, "aed");
    expect(lineKeys(harness)).toEqual([]);
    expect(inState(harness, { on: { mode: "aed" } })).toBe(true);
  });

  it("C3-PWR-029 PW20 the prompt hands the key to the other regions only after it closed, so the mode changes once", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    harness.events.length = 0;
    click(harness, "pacer");
    expect(harness.events.filter((type) => type === "mode.enterPacer")).toHaveLength(1);
    expect(inState(harness, { on: { mode: "pacer", prompt: "none" } })).toBe(true);
  });

  it("C3-PWR-029 PW21 a second On/Off press keeps the prompt and only starts the hold", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    press(harness, "on");
    expect(lineKeys(harness)).toEqual(["powerOff"]);
    harness.clock.advanceBy(8000);
    expect(snapshotOf(harness).value).toBe("off");
  });

  it("C3-PWR-029 a held On/Off key whose prompt opened at the press is discarded by the hard off", () => {
    const harness = startMachine();
    powerOn(harness);
    hold(harness, "on", 8000);
    expect(snapshotOf(harness).value).toBe("off");
    expect(lineKeys(harness)).toEqual([]);
  });

  it("C3-PWR-029 keeps the prompt when the On/Off key that opened it is released", () => {
    const harness = startMachine();
    powerOn(harness);
    press(harness, "on");
    release(harness, "on");
    expect(lineKeys(harness)).toEqual(["powerOff"]);
  });
});

describe("the pacer variant of the prompt", () => {
  it("C3-PWR-028 PW16 opens Switch off pacer? - Power off? while the pacer is active, with the softkeys of the prompt", () => {
    const harness = runningRig();
    click(harness, "on");
    expect(inState(harness, { on: { prompt: { offPrompt: "pacer" } } })).toBe(true);
    expect(messageLineOf(snapshotOf(harness))?.item.textKey).toBe(
      "device.monitorC3.msg.switchOffPacerPowerOff",
    );
    expect(promptLabels(harness)).toEqual(["-", "-", "-", "ok", "-", "-", "cancel"]);
  });

  it("C3-PWR-028 PW17 Cancel and the 10 s timeout keep the device on", () => {
    const harness = runningRig();
    click(harness, "on");
    harness.clock.advanceBy(10_000);
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    click(harness, "on");
    click(harness, "soft7");
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    expect(inState(harness, "on")).toBe(true);
  });

  it("C3-PWR-028 PW18 OK switches off through the shutdown image", () => {
    const harness = runningRig();
    click(harness, "on");
    click(harness, "soft4");
    expect(inState(harness, "shuttingDown")).toBe(true);
  });
});
