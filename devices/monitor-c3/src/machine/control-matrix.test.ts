import { describe, expect, it } from "vitest";

import {
  click,
  powerOn,
  profileWith,
  send,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";

import type { Harness } from "./harness.test-support.js";
import type { KeyName } from "./keys.js";

type PowerState =
  "off" | "booting" | "on" | "offPrompt" | "shuttingDown" | "codePrompt" | "powerDown";

const REQUIRED = profileWith({ access: { manualDefibCodeRequired: true } });

function inPowerState(state: PowerState): Harness {
  const harness = startMachine({ setup: REQUIRED });
  switch (state) {
    case "off":
      return harness;
    case "booting":
      click(harness, "on");
      harness.clock.advanceBy(5000);
      return harness;
    case "on":
      powerOn(harness);
      return harness;
    case "offPrompt":
      powerOn(harness);
      click(harness, "on");
      return harness;
    case "shuttingDown":
      powerOn(harness);
      click(harness, "on");
      click(harness, "soft4");
      return harness;
    case "codePrompt":
      powerOn(harness);
      click(harness, "manual");
      return harness;
    case "powerDown":
      powerOn(harness);
      for (const slot of [1, 2, 3] as const) {
        send(harness, { type: "server.setBattery", slot, levelPercent: 0 });
      }
      return harness;
  }
}

/** What a trainee can tell from the device: dark, starting up, shutting down, or the prompt and the mode. */
function observe(harness: Harness): string {
  const snapshot = snapshotOf(harness);
  if (snapshot.matches("off")) {
    return "off";
  }
  if (snapshot.matches("booting")) {
    return `booting/${snapshot.context.startMode}`;
  }
  if (snapshot.matches("shuttingDown")) {
    return "shutdown";
  }
  const prompt = snapshot.matches({ on: { prompt: "none" } })
    ? "none"
    : snapshot.matches({ on: { prompt: "offPrompt" } })
      ? "offPrompt"
      : snapshot.matches({ on: { prompt: { codePrompt: "entry" } } })
        ? "codeEntry"
        : snapshot.matches({ on: { prompt: { codePrompt: "retry" } } })
          ? "codeRetry"
          : "powerDown";
  return `${prompt}/${snapshot.context.mode}`;
}

const STATES: readonly PowerState[] = [
  "off",
  "booting",
  "on",
  "offPrompt",
  "shuttingDown",
  "codePrompt",
  "powerDown",
];

/** One row of the matrix: the key and what a trainee sees after it in each power state, in the order of STATES. */
interface MatrixRow {
  readonly key: KeyName;
  readonly outcomes: readonly string[];
}

/** The control matrix of 03 for the keys that decide a mode, with the access code required. */
const MATRIX: readonly MatrixRow[] = [
  {
    key: "aed",
    outcomes: [
      "booting/aed",
      "booting/monitoring",
      "none/aed",
      "none/aed",
      "shutdown",
      "none/aed",
      "powerDown/aed",
    ],
  },
  {
    key: "manual",
    outcomes: [
      "booting/manual",
      "booting/monitoring",
      "codeEntry/monitoring",
      "codeEntry/monitoring",
      "shutdown",
      "codeEntry/monitoring",
      "powerDown/monitoring",
    ],
  },
  {
    key: "charge",
    outcomes: [
      "off",
      "booting/monitoring",
      "codeEntry/monitoring",
      "codeEntry/monitoring",
      "shutdown",
      "codeEntry/monitoring",
      "powerDown/monitoring",
    ],
  },
  {
    key: "analyse",
    outcomes: [
      "off",
      "booting/monitoring",
      "none/aed",
      "none/aed",
      "shutdown",
      "none/aed",
      "powerDown/aed",
    ],
  },
  {
    key: "pacer",
    outcomes: [
      "off",
      "booting/monitoring",
      "none/pacer",
      "none/pacer",
      "shutdown",
      "none/pacer",
      "powerDown/pacer",
    ],
  },
  {
    key: "monitor",
    outcomes: [
      "off",
      "booting/monitoring",
      "none/monitoring",
      "none/monitoring",
      "shutdown",
      "none/monitoring",
      "powerDown/monitoring",
    ],
  },
  {
    key: "back",
    outcomes: [
      "off",
      "booting/monitoring",
      "none/monitoring",
      "none/monitoring",
      "shutdown",
      "none/monitoring",
      "powerDown/monitoring",
    ],
  },
  {
    key: "home",
    outcomes: [
      "off",
      "booting/monitoring",
      "none/monitoring",
      "none/monitoring",
      "shutdown",
      "none/monitoring",
      "powerDown/monitoring",
    ],
  },
  {
    key: "shock",
    outcomes: [
      "off",
      "booting/monitoring",
      "none/monitoring",
      "none/monitoring",
      "shutdown",
      "none/monitoring",
      "powerDown/monitoring",
    ],
  },
];

describe("the control matrix of the power area", () => {
  it.each(MATRIX)(
    "C3-CTL-057 C3-CTL-015 the $key key in the seven power states",
    ({ key, outcomes }) => {
      expect(outcomes).toHaveLength(STATES.length);
      STATES.forEach((state, index) => {
        const harness = inPowerState(state);
        click(harness, key);
        expect(observe(harness), `${key} in ${state}`).toBe(outcomes.at(index));
      });
    },
  );

  it("C3-CTL-057 the jog dial acts only in a powered state with no prompt, and closes the Power off? prompt as Cancel", () => {
    for (const state of STATES) {
      const harness = inPowerState(state);
      const before = observe(harness);
      send(harness, { type: "dial.rotate", delta: 1 });
      send(harness, { type: "dial.press" });
      const after = observe(harness);
      expect(after, `jog dial in ${state}`).toBe(
        state === "offPrompt" ? "none/monitoring" : before,
      );
    }
  });

  it("C3-CTL-057 the digit softkeys act only in the code entry; in every other state softkey 1 has no effect on the power state", () => {
    for (const state of STATES.filter((entry) => entry !== "codePrompt")) {
      const harness = inPowerState(state);
      const before = observe(harness);
      click(harness, "soft1");
      expect(observe(harness), `softkey 1 in ${state}`).toBe(before);
    }
    const entry = inPowerState("codePrompt");
    click(entry, "soft1");
    expect(snapshotOf(entry).context.codeDigits).toBe("0");
  });
});
