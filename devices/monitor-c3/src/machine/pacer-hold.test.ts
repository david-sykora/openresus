import { describe, expect, it } from "vitest";

import { dialPress, hold, inState, rotate } from "./harness.test-support.js";
import { nibpOf, openNibp } from "./nibp-rig.test-support.js";
import {
  PACER_PATIENT,
  changePatient,
  click,
  pacerModeRig,
  pacerOf,
  pacerRig,
  runningRig,
  snapshotOf,
} from "./pacer-rig.test-support.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { Harness } from "./harness.test-support.js";

/** Lead II is lost: the FIX prompt opens in DEMAND. */
const LEAD_II_OFF: PatientOverrides = {
  attachments: { pads: true, ecgLeads: { set: "limb5", off: ["LL"] } },
};

/** A prompt that is open and what it leaves when it is closed as No or Cancel. */
interface PromptCase {
  readonly name: string;
  readonly open: () => Harness;
  readonly isOpen: (harness: Harness) => boolean;
}

const CASES: readonly PromptCase[] = [
  {
    name: "Pause pacing?",
    open: (): Harness => {
      const harness = runningRig();
      click(harness, "soft6");
      return harness;
    },
    isOpen: (harness): boolean => pacerOf(harness).prompt?.kind === "pause",
  },
  {
    name: "Continue pacing?",
    open: (): Harness => {
      const harness = runningRig();
      click(harness, "soft6");
      click(harness, "soft3");
      click(harness, "soft4");
      return harness;
    },
    isOpen: (harness): boolean => pacerOf(harness).prompt?.kind === "continue",
  },
  {
    name: "Switch off pacer? (Yes and No)",
    open: (): Harness => {
      const harness = runningRig();
      click(harness, "soft7");
      return harness;
    },
    isOpen: (harness): boolean => pacerOf(harness).prompt?.kind === "off",
  },
  {
    name: "Switch off pacer? (OK and Cancel)",
    open: (): Harness => {
      const harness = runningRig();
      click(harness, "aed");
      return harness;
    },
    isOpen: (harness): boolean => pacerOf(harness).prompt?.kind === "defib",
  },
  {
    name: "Switch pacer to FIX mode? after a loss of lead II",
    open: (): Harness => {
      const harness = runningRig();
      changePatient(harness, LEAD_II_OFF);
      return harness;
    },
    isOpen: (harness): boolean => pacerOf(harness).therapy === "ecgPrompt",
  },
  {
    name: "Switch pacer to FIX mode? after DEMAND without lead II",
    open: (): Harness => {
      const harness = pacerModeRig({
        attachments: { pads: true, ecgLeads: { set: "none", off: [] } },
      });
      click(harness, "soft4");
      click(harness, "soft3");
      click(harness, "soft4");
      click(harness, "soft4");
      return harness;
    },
    isOpen: (harness): boolean => pacerOf(harness).prompt?.kind === "fixInfo",
  },
];

function palette(harness: Harness): "dark" | "light" {
  return inState(harness, { on: { display: "dark" } }) ? "dark" : "light";
}

describe("holding Monitor or Home during a pacer prompt", () => {
  it.each(CASES)(
    "C3-PAC-095 PA52 C3-CTL-054 holding Home for 3.5 s leaves $name open",
    ({ open, isOpen }) => {
      const harness = open();
      expect(isOpen(harness)).toBe(true);
      hold(harness, "home", 3500);
      expect(isOpen(harness)).toBe(true);
      expect(snapshotOf(harness).context.mode).toBe("pacer");
    },
  );

  it.each(CASES)(
    "C3-PAC-095 PA52 C3-PAC-083 holding Monitor for 3.5 s leaves $name open, stays in pacer mode and changes the palette only",
    ({ open, isOpen }) => {
      const harness = open();
      const before = palette(harness);
      const therapy = pacerOf(harness).therapy;
      hold(harness, "monitor", 3500);
      expect(isOpen(harness)).toBe(true);
      expect(snapshotOf(harness).context.mode).toBe("pacer");
      expect(pacerOf(harness).therapy).toBe(therapy);
      expect(palette(harness)).not.toBe(before);
    },
  );

  it.each(CASES)(
    "C3-PAC-095 PA52 a short press of Home closes $name as No or Cancel",
    ({ open, isOpen }) => {
      const harness = open();
      click(harness, "home");
      expect(isOpen(harness)).toBe(false);
      expect(snapshotOf(harness).context.mode).toBe("pacer");
    },
  );

  it.each(CASES)(
    "C3-PAC-095 PA52 C3-CTL-017 a short press of Monitor closes $name as No or Cancel and then leaves to monitoring mode",
    ({ open, isOpen }) => {
      const harness = open();
      click(harness, "monitor");
      expect(isOpen(harness)).toBe(false);
      expect(snapshotOf(harness).context.mode).toBe("monitoring");
    },
  );

  it("C3-PAC-095 PA33 a short press closes the FIX prompt as No: the ECG-loss stop; a hold does not", () => {
    const held = runningRig();
    changePatient(held, LEAD_II_OFF);
    hold(held, "home", 3500);
    expect(pacerOf(held).therapy).toBe("ecgPrompt");
    const pressed = runningRig();
    changePatient(pressed, LEAD_II_OFF);
    click(pressed, "home");
    expect(pacerOf(pressed).therapy).toBe("ecgPaused");
  });

  it("C3-PAC-095 the 10 s of the prompt keep running while a key is held", () => {
    const harness = runningRig();
    click(harness, "soft6");
    hold(harness, "home", 3500);
    harness.clock.advanceBy(6499);
    expect(pacerOf(harness).prompt).toBeDefined();
    harness.clock.advanceBy(1);
    expect(pacerOf(harness).prompt).toBeUndefined();
  });

  it("C3-PAC-095 a defibrillation prompt in monitoring mode stays open while Monitor is held and closes at the short release", () => {
    const harness = runningRig();
    click(harness, "monitor");
    changePatient(harness, PACER_PATIENT);
    click(harness, "aed");
    expect(pacerOf(harness).prompt?.kind).toBe("defib");
    hold(harness, "monitor", 3500);
    expect(pacerOf(harness).prompt?.kind).toBe("defib");
    click(harness, "monitor");
    expect(pacerOf(harness).prompt).toBeUndefined();
    expect(pacerOf(harness).therapy).toBe("running");
  });

  it("C3-PAC-074 C3-PAC-094 PA09 PA49 C3-CTL-054 a held Home or Monitor ends no selection and leaves neither the picture nor pacer mode; the short press does", () => {
    for (const key of ["home", "monitor"] as const) {
      const selecting = pacerModeRig();
      click(selecting, "soft5");
      hold(selecting, key, 3500);
      expect(pacerOf(selecting).panel).toBe("editFrequency");
      expect(snapshotOf(selecting).context.mode).toBe("pacer");
      const picture = pacerRig();
      click(picture, "pacer");
      hold(picture, key, 3500);
      expect(pacerOf(picture).panel).toBe("placement");
      expect(snapshotOf(picture).context.mode).toBe("pacer");
    }
    const short = pacerModeRig();
    click(short, "soft5");
    click(short, "home");
    expect(pacerOf(short).panel).toBe("basic");
  });
});

/** What is open besides the pacer prompt in monitoring mode, with the pacer running. */
interface OpenThing {
  readonly name: string;
  readonly open: (harness: Harness) => void;
  readonly isOpen: (harness: Harness) => boolean;
  /** The menus of the part `ui` close when the prompt opens (OQ-824); the NIBP user interface stays. */
  readonly closesWithPrompt: boolean;
}

const OPEN_THINGS: readonly OpenThing[] = [
  {
    name: "a highlight",
    open: (harness): void => {
      rotate(harness, 1);
    },
    isOpen: (harness): boolean => snapshotOf(harness).context.ui.highlight !== undefined,
    closesWithPrompt: true,
  },
  {
    name: "a context menu",
    open: (harness): void => {
      rotate(harness, 1);
      dialPress(harness);
    },
    isOpen: (harness): boolean => inState(harness, { on: { ui: { menu: "contextMenu" } } }),
    closesWithPrompt: true,
  },
  {
    name: "the main menu",
    open: (harness): void => {
      dialPress(harness);
    },
    isOpen: (harness): boolean => inState(harness, { on: { ui: { menu: "mainMenu" } } }),
    closesWithPrompt: true,
  },
  {
    name: "a softkey context menu",
    open: (harness): void => {
      click(harness, "soft1");
    },
    isOpen: (harness): boolean => snapshotOf(harness).context.ui.softkeyMenu !== undefined,
    closesWithPrompt: true,
  },
  {
    name: "the NIBP user interface",
    open: (harness): void => {
      openNibp(harness);
    },
    isOpen: (harness): boolean => nibpOf(harness).ui !== "closed",
    closesWithPrompt: false,
  },
];

/** The pacer runs in monitoring mode, something is open and lead II is lost: the FIX prompt opens. */
function promptOverOpenThing(thing: OpenThing): Harness {
  const harness = runningRig();
  click(harness, "monitor");
  thing.open(harness);
  expect(thing.isOpen(harness)).toBe(true);
  changePatient(harness, LEAD_II_OFF);
  expect(pacerOf(harness).therapy).toBe("ecgPrompt");
  return harness;
}

describe("Monitor and Home over a menu or the NIBP user interface during a pacer prompt", () => {
  it.each(OPEN_THINGS)(
    "C3-PAC-095 OQ-824 C3-OPT-040 the FIX prompt that opens closes $name only if it is a menu of the part ui",
    (thing) => {
      const harness = promptOverOpenThing(thing);
      expect(thing.isOpen(harness)).toBe(!thing.closesWithPrompt);
    },
  );

  it.each(OPEN_THINGS)(
    "C3-PAC-095 PA52 UI32 NB03 C3-CTL-017 a short press of Monitor closes the FIX prompt as No and then $name",
    (thing) => {
      const harness = promptOverOpenThing(thing);
      click(harness, "monitor");
      expect(pacerOf(harness).therapy).toBe("ecgPaused");
      expect(thing.isOpen(harness)).toBe(false);
      expect(snapshotOf(harness).context.mode).toBe("monitoring");
    },
  );

  it.each(OPEN_THINGS)(
    "C3-PAC-095 PA52 a short press of Home closes the FIX prompt as No and does nothing more to $name",
    (thing) => {
      const harness = promptOverOpenThing(thing);
      click(harness, "home");
      expect(pacerOf(harness).therapy).toBe("ecgPaused");
      expect(thing.isOpen(harness)).toBe(!thing.closesWithPrompt);
    },
  );

  /* The softkey context menu closes by its own 3 s timeout (UI27), so a 3.5 s hold cannot show it open. */
  it.each(OPEN_THINGS.filter((thing) => thing.name !== "a softkey context menu"))(
    "C3-PAC-095 PA52 C3-CTL-054 holding Monitor for 3.5 s leaves the FIX prompt open and $name as the prompt left it",
    (thing) => {
      const harness = promptOverOpenThing(thing);
      hold(harness, "monitor", 3500);
      expect(pacerOf(harness).therapy).toBe("ecgPrompt");
      expect(thing.isOpen(harness)).toBe(!thing.closesWithPrompt);
    },
  );
});
