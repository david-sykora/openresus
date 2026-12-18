import { describe, expect, it } from "vitest";

import {
  BOOT_MS,
  SHORT_BOOT_MS,
  click,
  dialPress,
  inState,
  lineKeys,
  powerOn,
  profileWith,
  rotate,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { fillCodePlaces, messageLineOf } from "./selectors/message-line.js";
import { softkeyLineOf } from "./selectors/softkeys.js";

import type { Harness } from "./harness.test-support.js";
import type { KeyName } from "./keys.js";

const REQUIRED = profileWith({
  access: { manualDefibCodeRequired: true, manualDefibCode: "0278" },
});

/** The digit softkeys 1 to 5 stand for `0` to `4` on page 1 and `5` to `9` on page 2. */
const PAGE_1: Readonly<Record<string, KeyName>> = {
  "0": "soft1",
  "1": "soft2",
  "2": "soft3",
  "3": "soft4",
  "4": "soft5",
};
const PAGE_2: Readonly<Record<string, KeyName>> = {
  "5": "soft1",
  "6": "soft2",
  "7": "soft3",
  "8": "soft4",
  "9": "soft5",
};

/** Enters `0278` as a trainee does: `0` and `2` on page 1, `➔`, `7` and `8` on page 2. */
function enterRightCode(harness: Harness): void {
  click(harness, PAGE_1["0"] ?? "soft1");
  click(harness, PAGE_1["2"] ?? "soft1");
  click(harness, "soft6");
  click(harness, PAGE_2["7"] ?? "soft1");
  click(harness, PAGE_2["8"] ?? "soft1");
}

function enterWrongCode(harness: Harness): void {
  for (const key of ["soft1", "soft1", "soft1", "soft1"] as const) {
    click(harness, key);
  }
}

function startOn(): Harness {
  const harness = startMachine({ setup: REQUIRED });
  powerOn(harness);
  return harness;
}

describe("the access-code prompt", () => {
  it("C3-PWR-081 C3-PWR-085 PW34 MA02 opens when the Manual key is pressed with the code required", () => {
    const harness = startOn();
    click(harness, "manual");
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" }, mode: "monitoring" } })).toBe(
      true,
    );
  });

  it("C3-PWR-085 C3-CTL-049 MA02 opens for the Charge key outside manual mode and charges nothing", () => {
    const harness = startOn();
    click(harness, "charge");
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" }, mode: "monitoring" } })).toBe(
      true,
    );
    expect(harness.effects.filter((effect) => effect.type === "sendAction")).toHaveLength(1);
  });

  it("C3-PWR-085 AE43 opens from AED mode and the AED state continues under the prompt", () => {
    const harness = startOn();
    click(harness, "aed");
    click(harness, "manual");
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" }, mode: "aed" } })).toBe(true);
  });

  it("C3-PWR-085 opens from pacer mode", () => {
    const harness = startOn();
    click(harness, "pacer");
    click(harness, "charge");
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" }, mode: "pacer" } })).toBe(true);
  });

  it("C3-PWR-081 never opens when the code is not required", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "manual");
    expect(inState(harness, { on: { prompt: "none", mode: "manual" } })).toBe(true);
  });

  it("C3-PWR-081 never asks for a code for the Pacer key (the pacer authorisation is not modelled, OQ-567)", () => {
    const harness = startOn();
    click(harness, "pacer");
    expect(inState(harness, { on: { prompt: "none", mode: "pacer" } })).toBe(true);
  });

  it("C3-PWR-082 PW34 shows Enter code: _ _ _ _ in information style with the digit softkeys 0 to 4, ➔ and Cancel", () => {
    const harness = startOn();
    click(harness, "manual");
    expect(messageLineOf(snapshotOf(harness))?.item).toMatchObject({
      textKey: "device.monitorC3.msg.enterCode",
      style: "information",
    });
    const line = softkeyLineOf(snapshotOf(harness));
    expect(line.owner).toBe("codeEntry");
    expect(
      line.labels.map((label) => (label.kind === "symbol" ? label.symbol : label.kind)),
    ).toEqual(["0", "1", "2", "3", "4", "➔", "text"]);
    expect(line.labels[6]).toEqual({ kind: "text", textKey: "device.monitorC3.softkey.cancel" });
  });

  it("C3-PWR-082 PW44 fills the next place with the digit of the softkey, up to three digits", () => {
    const harness = startOn();
    click(harness, "manual");
    click(harness, "soft2");
    expect(snapshotOf(harness).context.codeDigits).toBe("1");
    click(harness, "soft5");
    expect(snapshotOf(harness).context.codeDigits).toBe("14");
    click(harness, "soft3");
    expect(snapshotOf(harness).context.codeDigits).toBe("142");
    expect(fillCodePlaces("Enter code: _ _ _ _", "142")).toBe("Enter code: 1 4 2 _");
    expect(fillCodePlaces("Enter code: _ _ _ _", "")).toBe("Enter code: _ _ _ _");
    expect(fillCodePlaces("Enter code: _ _ _ _", "1234")).toBe("Enter code: 1 2 3 4");
  });

  it("C3-PWR-084 PW45 shows 5 to 9 and ⬅ after ➔, keeps the digits entered and stays on the page until changed", () => {
    const harness = startOn();
    click(harness, "manual");
    click(harness, "soft2");
    click(harness, "soft6");
    const page2 = softkeyLineOf(snapshotOf(harness)).labels.map((label) =>
      label.kind === "symbol" ? label.symbol : "",
    );
    expect(page2.slice(0, 6)).toEqual(["5", "6", "7", "8", "9", "⬅"]);
    expect(snapshotOf(harness).context.codeDigits).toBe("1");
    click(harness, "soft3");
    expect(snapshotOf(harness).context.codeDigits).toBe("17");
    expect(snapshotOf(harness).context.codePage).toBe(2);
    click(harness, "soft6");
    expect(snapshotOf(harness).context.codePage).toBe(1);
    expect(softkeyLineOf(snapshotOf(harness)).labels[0]).toEqual({ kind: "symbol", symbol: "0" });
  });

  it("C3-PWR-086 PW35 OM11 a correct code closes the prompt and enters manual mode, unlocked for the mission", () => {
    const harness = startOn();
    click(harness, "manual");
    enterRightCode(harness);
    expect(inState(harness, { on: { prompt: "none", mode: "manual" } })).toBe(true);
    expect(snapshotOf(harness).context.unlocked).toBe(true);
    expect(lineKeys(harness)).toEqual([]);
  });

  it("C3-PWR-085 once unlocked, Manual and Charge enter manual mode at once for the rest of the mission", () => {
    const harness = startOn();
    click(harness, "manual");
    enterRightCode(harness);
    click(harness, "aed");
    click(harness, "manual");
    expect(inState(harness, { on: { prompt: "none", mode: "manual" } })).toBe(true);
    click(harness, "monitor");
    click(harness, "charge");
    expect(inState(harness, { on: { prompt: "none", mode: "manual" } })).toBe(true);
  });

  it("C3-PWR-087 C3-MSG-006 PW36 a wrong code shows Code invalid - Retry? as a question with Yes on softkey 3 and No on softkey 5", () => {
    const harness = startOn();
    click(harness, "manual");
    enterWrongCode(harness);
    expect(inState(harness, { on: { prompt: { codePrompt: "retry" } } })).toBe(true);
    expect(messageLineOf(snapshotOf(harness))?.item).toMatchObject({
      textKey: "device.monitorC3.msg.codeInvalid",
      style: "question",
    });
    expect(lineKeys(harness)).toEqual(["codeInvalid"]);
    const labels = softkeyLineOf(snapshotOf(harness)).labels.map((label) => label.kind);
    expect(labels).toEqual(["blank", "blank", "text", "blank", "text", "blank", "blank"]);
  });

  it("C3-PWR-087 PW37 Yes opens an empty code prompt on page 1", () => {
    const harness = startOn();
    click(harness, "manual");
    click(harness, "soft6");
    enterWrongCode(harness);
    click(harness, "soft3");
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" } } })).toBe(true);
    expect(snapshotOf(harness).context.codeDigits).toBe("");
    expect(snapshotOf(harness).context.codePage).toBe(1);
    expect(lineKeys(harness)).toEqual(["enterCode"]);
  });

  it("C3-PWR-087 PW38 OQ-560 No closes the prompt and the previous mode stays", () => {
    const harness = startOn();
    click(harness, "aed");
    click(harness, "manual");
    enterWrongCode(harness);
    click(harness, "soft5");
    expect(inState(harness, { on: { prompt: "none", mode: "aed" } })).toBe(true);
    expect(lineKeys(harness)).toEqual([]);
  });

  it("C3-PWR-087 PW38 closes by itself after 10 s without an answer, 9.999 s is still open", () => {
    const harness = startOn();
    click(harness, "manual");
    enterWrongCode(harness);
    harness.clock.advanceBy(9999);
    expect(inState(harness, { on: { prompt: { codePrompt: "retry" } } })).toBe(true);
    harness.clock.advanceBy(1);
    expect(inState(harness, { on: { prompt: "none", mode: "monitoring" } })).toBe(true);
  });

  it("C3-PWR-087 PW46 the blank softkeys of the wrong-code prompt have no effect", () => {
    const harness = startOn();
    click(harness, "manual");
    enterWrongCode(harness);
    for (const key of ["soft1", "soft2", "soft4", "soft6", "soft7"] as const) {
      click(harness, key);
    }
    expect(inState(harness, { on: { prompt: { codePrompt: "retry" } } })).toBe(true);
  });

  it("C3-PWR-088 PW38 OM12 Cancel, Back and Home close the prompt and the previous mode stays", () => {
    for (const key of ["soft7", "back", "home"] as const) {
      const harness = startOn();
      click(harness, "pacer");
      click(harness, "manual");
      click(harness, "soft2");
      click(harness, key);
      expect(inState(harness, { on: { prompt: "none", mode: "pacer" } })).toBe(true);
      expect(snapshotOf(harness).context.unlocked).toBe(false);
    }
  });

  it("C3-PWR-088 OQ-561 the Manual and Charge keys and the jog dial have no effect during the entry", () => {
    const harness = startOn();
    click(harness, "manual");
    click(harness, "soft3");
    click(harness, "manual");
    click(harness, "charge");
    rotate(harness, 1);
    dialPress(harness);
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" } } })).toBe(true);
    expect(snapshotOf(harness).context.codeDigits).toBe("2");
  });

  it("C3-PWR-088 PW40 any other key closes the prompt and then performs its normal function", () => {
    const harness = startOn();
    click(harness, "manual");
    click(harness, "pacer");
    expect(inState(harness, { on: { prompt: "none", mode: "pacer" } })).toBe(true);
    click(harness, "manual");
    click(harness, "aed");
    expect(inState(harness, { on: { prompt: "none", mode: "aed" } })).toBe(true);
  });

  it("C3-PWR-088 PW39 On/Off closes the entry and opens Power off? instead", () => {
    const harness = startOn();
    click(harness, "manual");
    click(harness, "on");
    expect(inState(harness, { on: { prompt: { offPrompt: "normal" } } })).toBe(true);
    expect(lineKeys(harness)).toEqual(["powerOff"]);
  });

  it("C3-PWR-088 OQ-561 the code prompt has no timeout", () => {
    const harness = startOn();
    click(harness, "manual");
    harness.clock.advanceBy(3_600_000);
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" } } })).toBe(true);
  });

  it("C3-PWR-021 PW41 OM04 a switch-on with Manual and the code required ends on the monitoring screen with the prompt", () => {
    const harness = startMachine({ setup: REQUIRED });
    click(harness, "manual");
    harness.clock.advanceBy(SHORT_BOOT_MS);
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" }, mode: "monitoring" } })).toBe(
      true,
    );
  });

  it("C3-PWR-021 PW41 OM11 the correct code after a Manual switch-on enters manual mode", () => {
    const harness = startMachine({ setup: REQUIRED });
    click(harness, "manual");
    harness.clock.advanceBy(SHORT_BOOT_MS);
    enterRightCode(harness);
    expect(inState(harness, { on: { prompt: "none", mode: "manual" } })).toBe(true);
  });

  it("C3-PWR-021 PW38 OQ-545 Cancel after a Manual switch-on leaves the device in monitoring mode", () => {
    const harness = startMachine({ setup: REQUIRED });
    click(harness, "manual");
    harness.clock.advanceBy(SHORT_BOOT_MS);
    click(harness, "soft7");
    expect(inState(harness, { on: { prompt: "none", mode: "monitoring" } })).toBe(true);
  });

  it("C3-PWR-021 starts in manual mode at once when the code is not required", () => {
    const harness = startMachine();
    click(harness, "manual");
    harness.clock.advanceBy(SHORT_BOOT_MS);
    expect(inState(harness, { on: { prompt: "none", mode: "manual" } })).toBe(true);
  });

  it("C3-PWR-085 asks again after a new switch-on: the unlock does not survive the mission", () => {
    const harness = startOn();
    click(harness, "manual");
    enterRightCode(harness);
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    click(harness, "on");
    harness.clock.advanceBy(BOOT_MS);
    click(harness, "manual");
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" } } })).toBe(true);
    expect(snapshotOf(harness).context.unlocked).toBe(false);
  });

  it("C3-PWR-005 C3-PWR-080 C3-PWR-083 stays at user level DEFAULT: the device has no login and no operator state", () => {
    const harness = startMachine();
    powerOn(harness);
    const keys = Object.keys(snapshotOf(harness).context);
    expect(keys.filter((key) => /level|login|operator|user/iu.test(key))).toEqual([]);
  });
});
