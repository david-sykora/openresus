import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { powerOn, send } from "../machine/harness.test-support.js";
import { armFailure, rngWithDuration } from "../machine/nibp-rig.test-support.js";
import { patientWith } from "./patient.test-support.js";
import { renderScreen } from "./screen.test-support.js";
import { anchoredX, textStyleOf } from "./typography.js";
import { NIBP_AREA, areaHeight } from "./vital-layout.js";

import type { HarnessOptions } from "../machine/harness.test-support.js";
import type { PatientOverrides } from "./patient.test-support.js";
import type { ScreenFixture } from "./screen.test-support.js";

afterEach(cleanup);

/** The module self-test and the message of the boot (3 s each, L15-PWR-008, L15-PWR-011). */
const MODULE_READY_MS = 3000;

/** The duration of every measurement of these tests: the result and the messages stand at known times. */
const MEASURE_MS = 40_000;

/** The cuff is attached, so the NIBP area is drawn below HR and SpO2. */
const CUFF: PatientOverrides = { attachments: { nibpCuff: true } };

/** The top of the NIBP area: the HR and SpO2 areas stand above it (L15-SCR-087). */
const AREA_TOP = areaHeight("hr") + areaHeight("spo2");

/** One text of the area with its position. */
interface PlacedText {
  readonly text: string;
  readonly x: number;
  readonly y: number;
}

/** What a NIBP screen test chooses besides the patient. */
interface NibpScreenOptions extends HarnessOptions {
  readonly locale?: string;
}

function nibpScreen(
  overrides: PatientOverrides = {},
  options: NibpScreenOptions = {},
): ScreenFixture {
  const fixture = renderScreen({
    patient: patientWith({ ...CUFF, ...overrides }),
    rng: rngWithDuration(MEASURE_MS),
    ...options,
  });
  powerOn(fixture.harness);
  send(fixture.harness, {
    type: "patient.updated",
    snapshot: patientWith({ ...CUFF, ...overrides }),
  });
  fixture.harness.clock.advanceBy(MODULE_READY_MS);
  fixture.refresh();
  return fixture;
}

function advance(fixture: ScreenFixture, ms: number): void {
  fixture.harness.clock.advanceBy(ms);
  fixture.refresh();
}

function pressNibp(fixture: ScreenFixture): void {
  send(fixture.harness, { type: "press.nibp" });
  send(fixture.harness, { type: "release.nibp" });
  fixture.refresh();
}

/** The texts of the NIBP area except the header band, with their positions. */
function valueTexts(fixture: ScreenFixture): readonly PlacedText[] {
  return Array.from(fixture.byId("area-nibp").querySelectorAll("text"))
    .filter((element) => element.closest('[data-testid="header-band"]') === null)
    .map((element) => ({
      text: element.textContent,
      x: Number(element.getAttribute("x")),
      y: Number(element.getAttribute("y")),
    }));
}

function dashGroups(fixture: ScreenFixture): number {
  return fixture.byId("area-nibp").querySelectorAll('[data-testid="value-dashes"]').length;
}

/** The position of the systolic number: right aligned at x 118, baseline +53. */
const SYSTOLIC = {
  x: anchoredX(textStyleOf("largeValue"), "end", NIBP_AREA.valueRight),
  y: AREA_TOP + NIBP_AREA.primaryBaseline,
};
/** The diastolic number, right aligned at x 118, baseline +91. */
const DIASTOLIC = {
  x: anchoredX(textStyleOf("largeValue"), "end", NIBP_AREA.valueRight),
  y: AREA_TOP + NIBP_AREA.secondaryBaseline,
};
/** MAP, left at x 4, baseline +91. */
const MAP = { x: NIBP_AREA.meanLeft, y: AREA_TOP + NIBP_AREA.meanBaseline };
/** The countdown, left at x 4, baseline +54. */
const COUNTDOWN = { x: NIBP_AREA.countdownLeft, y: AREA_TOP + NIBP_AREA.countdownBaseline };

function lowerRowText(fixture: ScreenFixture): string {
  return fixture.view
    .queryAllByTestId("message-row")
    .map((row) => row.textContent)
    .join("|");
}

describe("SC-120 NIBP area, no result", () => {
  it("SC-120 L15-NBP-001 L15-SCR-085 shows the header NIBP mmHg and dashes in the three positions", () => {
    const fixture = nibpScreen();
    const header = Array.from(
      fixture.byId("area-nibp").querySelectorAll('[data-testid="header-band"] text'),
    ).map((element) => element.textContent);
    expect(header).toEqual(["NIBP", "mmHg"]);
    expect(valueTexts(fixture)).toEqual([]);
    expect(dashGroups(fixture)).toBe(3);
  });
});

describe("SC-119 NIBP area, measuring", () => {
  it("SC-119 L15-NBP-002 shows the cuff number alone in the systolic position", () => {
    const fixture = nibpScreen();
    pressNibp(fixture);
    expect(valueTexts(fixture)).toEqual([{ text: "0", ...SYSTOLIC }]);
    expect(dashGroups(fixture)).toBe(0);
  });

  it("SC-119 OQ-331 the cuff number rises to the target in 8 s, four times per second", () => {
    const fixture = nibpScreen();
    pressNibp(fixture);
    advance(fixture, 250);
    expect(valueTexts(fixture)).toEqual([{ text: "5", ...SYSTOLIC }]);
    advance(fixture, 3750);
    expect(valueTexts(fixture)).toEqual([{ text: "80", ...SYSTOLIC }]);
    advance(fixture, 4000);
    expect(valueTexts(fixture)).toEqual([{ text: "160", ...SYSTOLIC }]);
    advance(fixture, 10_000);
    const mid = Number(valueTexts(fixture)[0]?.text);
    expect(mid).toBeLessThan(160);
    expect(mid).toBeGreaterThan(60);
  });

  it("SC-119 L15-NBP-002 the diastolic number and MAP are blank: the previous result is not shown while measuring", () => {
    const fixture = nibpScreen();
    pressNibp(fixture);
    advance(fixture, MEASURE_MS);
    expect(valueTexts(fixture).map((placed) => placed.text)).toEqual(["120", "80", "93"]);
    pressNibp(fixture);
    expect(valueTexts(fixture)).toEqual([{ text: "0", ...SYSTOLIC }]);
  });
});

describe("SC-118 NIBP area, last result", () => {
  it("SC-118 L15-NBP-002 L15-NBP-008 L15-SCR-036 shows systolic and diastolic large and MAP small without brackets", () => {
    const fixture = nibpScreen();
    pressNibp(fixture);
    advance(fixture, MEASURE_MS);
    expect(valueTexts(fixture)).toEqual([
      { text: "120", ...SYSTOLIC },
      { text: "80", ...DIASTOLIC },
      { text: "93", ...MAP },
    ]);
    expect(fixture.byId("area-nibp").textContent).not.toMatch(/[()]/u);
    expect(dashGroups(fixture)).toBe(0);
  });

  it("SC-118 OQ-021 a pressure outside the measurable range is shown as measured", () => {
    const fixture = nibpScreen({ vitals: { systolic: 250, diastolic: 150 } });
    pressNibp(fixture);
    advance(fixture, MEASURE_MS);
    expect(valueTexts(fixture).map((placed) => placed.text)).toEqual(["250", "150", "183"]);
  });

  it("SC-118 after a cancel the area shows the previous result", () => {
    const fixture = nibpScreen();
    pressNibp(fixture);
    advance(fixture, MEASURE_MS);
    pressNibp(fixture);
    advance(fixture, 10_000);
    pressNibp(fixture);
    expect(valueTexts(fixture).map((placed) => placed.text)).toEqual(["120", "80", "93"]);
  });

  it("SC-120 OQ-332 L15-NBP-008 a null pressure at the end shows dashes and no message", () => {
    const fixture = nibpScreen({ vitals: { systolic: null, diastolic: null } });
    pressNibp(fixture);
    advance(fixture, MEASURE_MS);
    expect(valueTexts(fixture)).toEqual([]);
    expect(dashGroups(fixture)).toBe(3);
    expect(lowerRowText(fixture)).toBe("");
  });
});

describe("SC-121 NIBP interval countdown", () => {
  it("SC-121 L15-NBP-005 L15-SCR-085 shows MM:SS at x 4, baseline +54, above the dashes", () => {
    const fixture = nibpScreen();
    send(fixture.harness, { type: "ui.nibpInterval", minutes: 5 });
    fixture.refresh();
    expect(valueTexts(fixture)).toEqual([{ text: "05:00", ...COUNTDOWN }]);
    expect(dashGroups(fixture)).toBe(3);
    advance(fixture, 1000);
    expect(valueTexts(fixture)).toEqual([{ text: "04:59", ...COUNTDOWN }]);
  });

  it("SC-121 L15-NBP-005 shows the countdown with the result", () => {
    const fixture = nibpScreen();
    pressNibp(fixture);
    advance(fixture, MEASURE_MS);
    send(fixture.harness, { type: "ui.nibpInterval", minutes: 10 });
    fixture.refresh();
    expect(valueTexts(fixture)).toEqual([
      { text: "120", ...SYSTOLIC },
      { text: "80", ...DIASTOLIC },
      { text: "93", ...MAP },
      { text: "10:00", ...COUNTDOWN },
    ]);
  });

  it("SC-121 hides the countdown while a measurement runs and shows it again after", () => {
    const fixture = nibpScreen();
    send(fixture.harness, { type: "ui.nibpInterval", minutes: 2 });
    pressNibp(fixture);
    expect(valueTexts(fixture).map((placed) => placed.text)).toEqual(["0"]);
    advance(fixture, MEASURE_MS);
    expect(valueTexts(fixture).map((placed) => placed.text)).toEqual([
      "120",
      "80",
      "93",
      expect.stringMatching(/^01:/u),
    ]);
  });

  it("SC-121 L15-NBP-005 Off removes the countdown", () => {
    const fixture = nibpScreen();
    send(fixture.harness, { type: "ui.nibpInterval", minutes: 2 });
    send(fixture.harness, { type: "ui.nibpInterval", minutes: "off" });
    fixture.refresh();
    expect(valueTexts(fixture)).toEqual([]);
  });
});

describe("SC-122 NIBP failure", () => {
  it.each([
    ["weakPulse", "NIBP Weak Pulse"],
    ["motion", "NIBP Motion"],
    ["timeOut", "NIBP Time Out"],
    ["overpressure", "NIBP Overpressure"],
    ["airLeak", "NIBP Air Leak"],
  ] as const)(
    "SC-122 L15-NBP-006 an armed %s shows dashes and the message %s for 3 s",
    (kind, message) => {
      const fixture = nibpScreen();
      armFailure(fixture.harness, kind);
      pressNibp(fixture);
      advance(fixture, MEASURE_MS);
      expect(valueTexts(fixture)).toEqual([]);
      expect(dashGroups(fixture)).toBe(3);
      expect(lowerRowText(fixture)).toBe(message);
      advance(fixture, 3000);
      expect(lowerRowText(fixture)).toBe("");
      expect(dashGroups(fixture)).toBe(3);
    },
  );

  it("SC-122 NB08 fail now shows the dashes and the message at once", () => {
    const fixture = nibpScreen();
    pressNibp(fixture);
    advance(fixture, 10_000);
    send(fixture.harness, { type: "server.nibpFailNow", kind: "motion" });
    fixture.refresh();
    expect(dashGroups(fixture)).toBe(3);
    expect(lowerRowText(fixture)).toBe("NIBP Motion");
  });

  it("SC-122 L15-MSG-004 the message is shown in Czech", () => {
    const fixture = nibpScreen({}, { locale: "cs" });
    armFailure(fixture.harness, "airLeak");
    pressNibp(fixture);
    advance(fixture, MEASURE_MS);
    expect(lowerRowText(fixture)).toBe("NIBP Únik vzduchu");
  });
});

describe("NIBP messages", () => {
  it("NB03 L15-NBP-002 NIBP without a cuff shows NIBP Check Cuff in the lower row (cuff area absent)", () => {
    const fixture = nibpScreen({ attachments: { nibpCuff: false } });
    pressNibp(fixture);
    expect(lowerRowText(fixture)).toBe("NIBP Check Cuff");
    expect(fixture.view.queryByTestId("area-nibp")).toBeNull();
  });

  it("NB02 L15-NBP-001 NIBP during the self-test shows NIBP Initializing", () => {
    const fixture = renderScreen({ patient: patientWith(CUFF) });
    powerOn(fixture.harness);
    send(fixture.harness, { type: "patient.updated", snapshot: patientWith(CUFF) });
    advance(fixture, 500);
    pressNibp(fixture);
    expect(lowerRowText(fixture)).toContain("NIBP Initializing");
  });

  it("NB09 L15-NBP-004 L15-NBP-005 cancelling an interval measurement shows Auto NIBP Cancelled", () => {
    const fixture = nibpScreen();
    send(fixture.harness, { type: "ui.nibpInterval", minutes: 2 });
    advance(fixture, 120_000);
    advance(fixture, 5000);
    pressNibp(fixture);
    expect(lowerRowText(fixture)).toBe("Auto NIBP Cancelled");
  });
});
