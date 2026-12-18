import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { aedOptions } from "../machine/aed-options-rig.test-support.js";
import { ADVISORY_PROFILE } from "../machine/aed-rig.test-support.js";
import { powerOn, send, snapshotOf } from "../machine/harness.test-support.js";
import { selectScreen } from "../machine/index.js";
import { tap } from "../machine/therapy-rig.test-support.js";
import { patientInRhythm } from "../therapy/rhythms.test-support.js";
import { renderScreen } from "./screen.test-support.js";

import type { SetupProfile } from "../setup-profile.js";
import type { ScreenFixture } from "./screen.test-support.js";

afterEach(cleanup);

/** A screen over a device in AED mode (or advisory monitoring) with a patient in a rhythm. */
function screenWith(rhythm: string, setup: SetupProfile, locale = "en"): ScreenFixture {
  const patient = patientInRhythm(rhythm);
  const fixture = renderScreen({ patient, setup, locale });
  send(fixture.harness, { type: "patient.updated", snapshot: patient });
  powerOn(fixture.harness);
  fixture.refresh();
  return fixture;
}

function advance(fixture: ScreenFixture, ms: number): void {
  fixture.harness.clock.advanceBy(ms);
  fixture.refresh();
}

function press(fixture: ScreenFixture, control: "analyze" | "energyUp" | "charge"): void {
  tap(fixture.harness, control);
  fixture.refresh();
}

function turn(fixture: ScreenFixture, delta: -1 | 1): void {
  send(fixture.harness, { type: "dial.rotate", delta });
  fixture.refresh();
}

function pressDial(fixture: ScreenFixture): void {
  send(fixture.harness, { type: "dial.press" });
  fixture.refresh();
}

function panelText(fixture: ScreenFixture): string {
  return fixture.byId("menu-panel").textContent;
}

function screenId(fixture: ScreenFixture): string | undefined {
  return selectScreen(snapshotOf(fixture.harness));
}

/** Turns the active digit up `digit` times and accepts it. */
function acceptDigit(fixture: ScreenFixture, digit: number): void {
  for (let step = 0; step < digit; step += 1) {
    turn(fixture, 1);
  }
  pressDial(fixture);
}

describe("SC-033 the countdown of the initial CPR", () => {
  const setup = aedOptions({ initialCpr: "cprFirst", initialCprTimeS: 60 });

  it("SC-031 L15-AED-050 shows Start CPR without a timer for 3 s after the power on", () => {
    const fixture = screenWith("vf", setup);
    expect(screenId(fixture)).toBe("SC-031");
    expect(panelText(fixture)).toBe("AED ModeStart CPR");
    advance(fixture, 2999);
    expect(screenId(fixture)).toBe("SC-031");
  });

  it("SC-033 L15-AED-050 shows the countdown with the bottom line If you witnessed the arrest, push ANALYZE", () => {
    const fixture = screenWith("vf", setup);
    advance(fixture, 3000);
    expect(screenId(fixture)).toBe("SC-033");
    expect(panelText(fixture)).toBe(
      "AED ModeStart CPR1:00If you witnessed the arrest, push ANALYZE",
    );
  });

  it("SC-033 L15-AED-051 shows the same bottom line in the countdown of a first analysis with a shock", () => {
    const fixture = screenWith(
      "vf",
      aedOptions({ initialCpr: "analyzeFirst", initialCprTimeS: 30 }),
    );
    press(fixture, "analyze");
    advance(fixture, 5400 + 400);
    expect(screenId(fixture)).toBe("SC-033");
    expect(panelText(fixture)).toBe(
      "AED ModeStart CPR0:30If you witnessed the arrest, push ANALYZE",
    );
  });

  it("SC-032 L15-AED-051 shows the countdown without the bottom line after a first analysis of no shock", () => {
    const fixture = screenWith(
      "sinus",
      aedOptions({ initialCpr: "analyzeFirst", initialCprTimeS: 30 }),
    );
    press(fixture, "analyze");
    advance(fixture, 5400 + 400);
    expect(screenId(fixture)).toBe("SC-032");
    expect(panelText(fixture)).toBe("AED ModeStart CPR0:30");
  });

  it("SC-033 L15-AED-050 the countdown after the initial CPR is the normal one: SC-032", () => {
    const fixture = screenWith("vf", setup);
    advance(fixture, 3000);
    press(fixture, "analyze");
    advance(fixture, 5400 + 11_000);
    tap(fixture.harness, "shock");
    advance(fixture, 2500 + 400);
    expect(screenId(fixture)).toBe("SC-032");
  });
});

describe("SC-034 the pulse check prompt", () => {
  const setup = aedOptions({ pulseCheck: "always" });

  it("SC-034 L15-AED-053 shows Check for pulse, then If no pulse, start CPR under the AED Mode title", () => {
    const fixture = screenWith("sinus", setup);
    press(fixture, "analyze");
    advance(fixture, 5400 + 2300);
    expect(screenId(fixture)).toBe("SC-034");
    expect(panelText(fixture)).toBe("AED ModeCheck for pulse");
    advance(fixture, 3000);
    expect(screenId(fixture)).toBe("SC-034");
    expect(panelText(fixture)).toBe("AED ModeIf no pulse, start CPR");
    advance(fixture, 3000);
    expect(screenId(fixture)).toBe("SC-031");
  });

  it("SC-034 L15-AED-053 shows If no pulse, push ANALYZE at the end of the CPR interval", () => {
    const fixture = screenWith("sinus", setup);
    press(fixture, "analyze");
    advance(fixture, 5400 + 2300 + 6000 + 400 + 1000);
    const endMs = snapshotOf(fixture.harness).context.therapy.cprEndAtMs ?? 0;
    advance(fixture, endMs - fixture.harness.clock.now());
    expect(screenId(fixture)).toBe("SC-034");
    expect(panelText(fixture)).toBe("AED ModeIf no pulse, push ANALYZE");
  });
});

describe("SC-035 the confirmation of the Manual mode", () => {
  const setup = aedOptions({}, { manualAccess: "aedConfirmOnce" });

  it("SC-035 L15-AED-062 shows Enter Manual Mode? with Yes and No and the footer, No selected", () => {
    const fixture = screenWith("vf", setup);
    press(fixture, "energyUp");
    expect(screenId(fixture)).toBe("SC-035");
    expect(panelText(fixture)).toBe("Manual ModeEnter Manual Mode?YesNoPush Speed Dial to confirm");
    const selected = fixture.view
      .getAllByTestId("dialog-button")
      .map((button) => button.getAttribute("data-selected"));
    expect(selected).toEqual(["false", "true"]);
  });

  it("SC-035 L15-AED-062 the dial moves the selection to Yes and back", () => {
    const fixture = screenWith("vf", setup);
    press(fixture, "charge");
    turn(fixture, -1);
    const selected = (): (string | null)[] =>
      fixture.view.getAllByTestId("dialog-button").map((b) => b.getAttribute("data-selected"));
    expect(selected()).toEqual(["true", "false"]);
    turn(fixture, 1);
    expect(selected()).toEqual(["false", "true"]);
  });

  it("SC-035 L15-AED-062 the dialog replaces the AED panel and No brings it back", () => {
    const fixture = screenWith("vf", setup);
    press(fixture, "energyUp");
    expect(fixture.view.queryAllByTestId("menu-panel")).toHaveLength(1);
    expect(panelText(fixture)).not.toContain("AED Mode");
    pressDial(fixture);
    expect(screenId(fixture)).toBe("SC-022");
    expect(panelText(fixture)).toBe("AED ModePush ANALYZE");
  });

  it("SC-035 L15-AED-062 shows the texts of the Czech catalogue", () => {
    const fixture = screenWith("vf", setup, "cs");
    press(fixture, "energyUp");
    expect(panelText(fixture)).toBe(
      "Manuální režimPřejít do manuálního režimu?AnoNePotvrďte stiskem Speed Dial",
    );
  });

  it("SC-035 L15-AED-062 the AED timers run under the dialog: the analysis ends and the dialog stays", () => {
    const fixture = screenWith("vf", setup);
    press(fixture, "analyze");
    press(fixture, "energyUp");
    advance(fixture, 5400);
    expect(screenId(fixture)).toBe("SC-035");
    pressDial(fixture);
    expect(screenId(fixture)).toBe("SC-025");
  });

  it("SC-035 L15-AED-062 Yes enters the Manual mode and shows the home screen", () => {
    const fixture = screenWith("vf", setup);
    press(fixture, "energyUp");
    turn(fixture, -1);
    pressDial(fixture);
    expect(screenId(fixture)).toBe("SC-004");
    expect(fixture.view.queryByTestId("menu-panel")).toBeNull();
  });

  it("SC-035 L15-AED-062 advisory monitoring shows the dialog over the home screen", () => {
    const fixture = screenWith("sinus", ADVISORY_PROFILE);
    press(fixture, "energyUp");
    expect(screenId(fixture)).toBe("SC-035");
    expect(panelText(fixture)).toBe("Manual ModeEnter Manual Mode?YesNoPush Speed Dial to confirm");
  });
});

describe("SC-036 and SC-037 the passcode", () => {
  const setup = aedOptions({ passcode: "1234" }, { manualAccess: "aedPasscodeAlways" });

  it("SC-036 L15-AED-063 shows the prompt and the digits 0000 with the first digit active", () => {
    const fixture = screenWith("vf", setup);
    press(fixture, "energyUp");
    expect(screenId(fixture)).toBe("SC-036");
    expect(panelText(fixture)).toBe("Manual ModeEnter Manual Mode passcode0000");
    expect(fixture.view.queryAllByTestId("passcode-dot")).toHaveLength(0);
  });

  it("SC-036 L15-AED-063 the dial changes the active digit and a press accepts it as a dot", () => {
    const fixture = screenWith("vf", setup);
    press(fixture, "energyUp");
    turn(fixture, 1);
    expect(panelText(fixture)).toBe("Manual ModeEnter Manual Mode passcode1000");
    pressDial(fixture);
    expect(fixture.view.queryAllByTestId("passcode-dot")).toHaveLength(1);
    expect(panelText(fixture)).toBe("Manual ModeEnter Manual Mode passcode000");
    turn(fixture, 1);
    expect(panelText(fixture)).toBe("Manual ModeEnter Manual Mode passcode100");
    pressDial(fixture);
    expect(fixture.view.queryAllByTestId("passcode-dot")).toHaveLength(2);
  });

  it("SC-037 L15-AED-063 OQ-146 a wrong code shows Incorrect--Try again with the digits reset", () => {
    const fixture = screenWith("vf", setup);
    press(fixture, "energyUp");
    for (const digit of [1, 2, 3, 5]) {
      acceptDigit(fixture, digit);
    }
    expect(screenId(fixture)).toBe("SC-037");
    expect(panelText(fixture)).toBe(
      "Manual ModeEnter Manual Mode passcode0000Incorrect--Try again",
    );
    expect(fixture.view.queryAllByTestId("passcode-dot")).toHaveLength(0);
  });

  it("SC-037 L15-AED-063 the message goes with the first digit of the next attempt", () => {
    const fixture = screenWith("vf", setup);
    press(fixture, "energyUp");
    for (const digit of [1, 2, 3, 5]) {
      acceptDigit(fixture, digit);
    }
    acceptDigit(fixture, 1);
    expect(screenId(fixture)).toBe("SC-036");
    expect(panelText(fixture)).not.toContain("Incorrect");
  });

  it("SC-037 L15-AED-063 the third wrong code shows Access Denied in the message area and the AED panel", () => {
    const fixture = screenWith("vf", setup);
    press(fixture, "energyUp");
    for (let attempt = 0; attempt < 3; attempt += 1) {
      for (const digit of [0, 0, 0, 1]) {
        acceptDigit(fixture, digit);
      }
    }
    expect(screenId(fixture)).toBe("SC-022");
    expect(fixture.byId("message-area").textContent).toContain("Access Denied");
    advance(fixture, 3000);
    expect(fixture.byId("message-area").textContent).not.toContain("Access Denied");
  });

  it("SC-036 L15-AED-063 the right code enters the Manual mode", () => {
    const fixture = screenWith("vf", setup);
    press(fixture, "energyUp");
    for (const digit of [1, 2, 3, 4]) {
      acceptDigit(fixture, digit);
    }
    expect(screenId(fixture)).toBe("SC-004");
  });

  it("SC-036 L15-AED-063 shows the Czech prompt", () => {
    const fixture = screenWith("vf", setup, "cs");
    press(fixture, "energyUp");
    expect(panelText(fixture)).toBe("Manuální režimZadejte kód manuálního režimu0000");
  });
});

describe("Manual Mode Disabled", () => {
  it("L15-AED-064 shows Manual Mode Disabled in the message area for 3 s over the AED panel", () => {
    const fixture = screenWith("vf", aedOptions({}, { manualAccess: "aedRestricted" }));
    press(fixture, "energyUp");
    expect(screenId(fixture)).toBe("SC-022");
    expect(fixture.byId("message-area").textContent).toContain("Manual Mode Disabled");
    advance(fixture, 3000);
    expect(fixture.byId("message-area").textContent).not.toContain("Manual Mode Disabled");
  });
});

/** The body of the dialog panel: from below the rules under the title (y 37) to the bottom frame (y 267). */
const BODY_TOP = 37;
const BODY_HEIGHT = 230;

/** The `text` element of the menu panel with this content. */
function textElement(fixture: ScreenFixture, content: string): Element {
  const found = [...fixture.byId("menu-panel").querySelectorAll("text")].find(
    (element) => element.textContent === content,
  );
  if (found === undefined) {
    throw new Error(`No text "${content}" in the panel.`);
  }
  return found;
}

/** The share of the body height of the middle of the capitals of a text: the baseline minus half the cap height. */
function capShare(element: Element, capHeightPx: number): number {
  const baseline = Number(element.getAttribute("y"));
  return (baseline - capHeightPx / 2 - BODY_TOP) / BODY_HEIGHT;
}

describe("the lines of the Manual access dialogs sit at their positions", () => {
  /** The 23 px `panelLine` class has capitals of 17 px. */
  const CAP_HEIGHT_PX = 17;
  /** Half a percent of the body height: a baseline is rounded to whole pixels. */
  const TOLERANCE = 0.005;

  it("SC-035 L15-AED-062 the line is centred on 0.27 of the body height in the 23 px class", () => {
    const fixture = screenWith("vf", aedOptions({}, { manualAccess: "aedConfirmOnce" }));
    press(fixture, "energyUp");
    const line = textElement(fixture, "Enter Manual Mode?");
    expect(line.getAttribute("font-size")).toBe("23");
    expect(Math.abs(capShare(line, CAP_HEIGHT_PX) - 0.27)).toBeLessThan(TOLERANCE);
  });

  it("SC-035 L15-AED-062 the footer is centred on 0.91 of the body height (the ink includes the descender of p)", () => {
    const fixture = screenWith("vf", aedOptions({}, { manualAccess: "aedConfirmOnce" }));
    press(fixture, "energyUp");
    const footer = textElement(fixture, "Push Speed Dial to confirm");
    expect(footer.getAttribute("font-size")).toBe("23");
    // The ink of the footer reaches 6 px above the baseline at its centre (cap top to descender).
    const share = (Number(footer.getAttribute("y")) - 6 - BODY_TOP) / BODY_HEIGHT;
    expect(Math.abs(share - 0.91)).toBeLessThan(TOLERANCE);
  });

  it("SC-036 L15-AED-063 the prompt is the title line at 0.27 of the body height, above the box", () => {
    const fixture = screenWith(
      "vf",
      aedOptions({ passcode: "1234" }, { manualAccess: "aedPasscodeAlways" }),
    );
    press(fixture, "energyUp");
    const prompt = textElement(fixture, "Enter Manual Mode passcode");
    expect(prompt.getAttribute("font-size")).toBe("23");
    expect(Math.abs(capShare(prompt, CAP_HEIGHT_PX) - 0.27)).toBeLessThan(TOLERANCE);
    const box = fixture.view.getByTestId("passcode-box");
    expect(Number(box.getAttribute("y"))).toBeGreaterThan(Number(prompt.getAttribute("y")) + 10);
  });
});
