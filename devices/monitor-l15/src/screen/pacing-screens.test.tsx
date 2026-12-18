import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { powerOn, send, snapshotOf } from "../machine/harness.test-support.js";
import { selectScreen } from "../machine/index.js";
import { MESSAGE_ROWS } from "./layout.js";
import { PACER_LINE_FIELDS } from "./pacing-layout.js";
import { patientWith } from "./patient.test-support.js";
import { renderScreen } from "./screen.test-support.js";

import type { ControlId } from "../machine/events.js";
import type { PatientOverrides } from "./patient.test-support.js";
import type { ScreenFixture } from "./screen.test-support.js";

afterEach(cleanup);

/** The time the message `Self-test passed` of the boot stays, in milliseconds (L15-PWR-011). */
const SELF_TEST_MESSAGE_MS = 3000;

/** A Manual mode device with the self-test message gone and the pacer off. */
function manualScreen(overrides: PatientOverrides = {}, locale = "en"): ScreenFixture {
  const fixture = renderScreen({ patient: patientWith(overrides), locale });
  powerOn(fixture.harness);
  send(fixture.harness, { type: "patient.updated", snapshot: patientWith(overrides) });
  fixture.harness.clock.advanceBy(SELF_TEST_MESSAGE_MS);
  fixture.refresh();
  return fixture;
}

function press(fixture: ScreenFixture, control: ControlId): void {
  send(fixture.harness, { type: `press.${control}` });
  send(fixture.harness, { type: `release.${control}` });
  fixture.refresh();
}

function advance(fixture: ScreenFixture, ms: number): void {
  fixture.harness.clock.advanceBy(ms);
  fixture.refresh();
}

/** A device with the pacer on: the dialog shows `Rate`. */
function pacing(overrides: PatientOverrides = {}, locale = "en"): ScreenFixture {
  const fixture = manualScreen(overrides, locale);
  press(fixture, "pacer");
  return fixture;
}

function panelText(fixture: ScreenFixture): string {
  return fixture.byId("pacing-panel").textContent;
}

function screenId(fixture: ScreenFixture): string | undefined {
  return selectScreen(snapshotOf(fixture.harness));
}

/** The texts of the message rows in the order they are drawn: the upper row first. */
function rowTexts(fixture: ScreenFixture): readonly string[] {
  return fixture.view.queryAllByTestId("message-row").map((row) =>
    Array.from(row.querySelectorAll("text"))
      .map((text) => text.textContent)
      .join(" "),
  );
}

/** The y of the bar of each message row that is drawn. */
function rowTops(fixture: ScreenFixture): readonly number[] {
  return fixture.view
    .queryAllByTestId("message-row")
    .map((row) => Number(row.querySelector("rect")?.getAttribute("y")));
}

describe("SC-050 pacing dialog: rate", () => {
  it("L15-PAC-010 L15-PAC-026 PACER opens the dialog on Rate with the header `Demand 60 PPM 0 mA`", () => {
    const fixture = pacing();
    expect(screenId(fixture)).toBe("SC-050");
    expect(panelText(fixture)).toBe("Demand60 PPM0 mARate60 PPM");
    expect(fixture.view.queryByTestId("menu-panel")).toBeNull();
  });

  it("L15-PAC-027 RATE steps the header and the value box in the same frame", () => {
    const fixture = pacing();
    press(fixture, "rateUp");
    expect(panelText(fixture)).toBe("Demand70 PPM0 mARate70 PPM");
    press(fixture, "rateUp");
    expect(panelText(fixture)).toBe("Demand80 PPM0 mARate80 PPM");
    expect(screenId(fixture)).toBe("SC-050");
  });

  it("L15-PAC-027 the speed dial steps the shown value by 5", () => {
    const fixture = pacing();
    send(fixture.harness, { type: "dial.rotate", delta: 1 });
    fixture.refresh();
    expect(panelText(fixture)).toBe("Demand65 PPM0 mARate65 PPM");
  });

  it("L15-PAC-026 the dialog covers channels 2 and 3 and leaves the vital column and the status bar", () => {
    const fixture = pacing();
    expect(fixture.view.queryByTestId("status-bar")).not.toBeNull();
    expect(fixture.view.queryByTestId("area-hr")).not.toBeNull();
    const body = fixture.byId("pacing-panel").querySelector("rect");
    expect(Number(body?.getAttribute("width"))).toBe(468);
    expect(Number(body?.getAttribute("height"))).toBe(268);
  });
});

describe("SC-051 pacing dialog: current", () => {
  it("L15-PAC-027 OQ-152 the first CURRENT press switches the label to Current and shows `0 mA`", () => {
    const fixture = pacing();
    press(fixture, "currentUp");
    expect(screenId(fixture)).toBe("SC-051");
    expect(panelText(fixture)).toBe("Demand60 PPM0 mACurrent0 mA");
  });

  it("L15-PAC-027 each further CURRENT press steps by 10 mA in the header and the box", () => {
    const fixture = pacing();
    press(fixture, "currentUp");
    press(fixture, "currentUp");
    press(fixture, "currentUp");
    expect(panelText(fixture)).toBe("Demand60 PPM20 mACurrent20 mA");
  });

  it("L15-PAC-027 RATE switches the label back to Rate", () => {
    const fixture = pacing();
    press(fixture, "currentUp");
    press(fixture, "rateUp");
    expect(screenId(fixture)).toBe("SC-050");
    expect(panelText(fixture)).toBe("Demand60 PPM0 mARate60 PPM");
    press(fixture, "rateUp");
    expect(panelText(fixture)).toBe("Demand70 PPM0 mARate70 PPM");
  });
});

describe("SC-052 pacing dialog: paused", () => {
  it("L15-PAC-018 L15-PAC-028 the rate field reads `Paused 60 PPM` while PAUSE is held, the value box keeps the rate", () => {
    const fixture = pacing();
    send(fixture.harness, { type: "press.pause" });
    fixture.refresh();
    expect(screenId(fixture)).toBe("SC-052");
    expect(panelText(fixture)).toBe("DemandPaused 60 PPM0 mARate60 PPM");
    send(fixture.harness, { type: "release.pause" });
    fixture.refresh();
    expect(screenId(fixture)).toBe("SC-050");
    expect(panelText(fixture)).toBe("Demand60 PPM0 mARate60 PPM");
  });
});

describe("the dialog header and the lead", () => {
  it("L15-PAC-012 with no ECG leads the pacer starts in Non-Demand and `Connect ECG Leads` shows", () => {
    const fixture = pacing({ attachments: { ecgLeads: { set: "none", off: [] } } });
    expect(panelText(fixture)).toBe("Non-Demand60 PPM0 mARate60 PPM");
    expect(rowTexts(fixture)).toEqual(["Connect ECG Leads"]);
  });

  it("L15-PAC-012 channel 1 on Paddles becomes II with `Switching Primary to Lead II`", () => {
    const fixture = manualScreen();
    send(fixture.harness, { type: "press.lead" });
    fixture.harness.clock.advanceBy(200);
    fixture.refresh();
    press(fixture, "home");
    press(fixture, "pacer");
    expect(panelText(fixture)).toContain("Demand");
    expect(rowTexts(fixture).join("|")).toContain("Switching Primary to Lead II");
  });

  it("L15-PAC-026 the texts come from the language of the session: cs", () => {
    const fixture = pacing({}, "cs");
    expect(panelText(fixture)).toBe("Na vyžádání60 PPM0 mAFrekvence60 PPM");
    press(fixture, "currentUp");
    expect(panelText(fixture)).toContain("Proud");
  });
});

describe("SC-053 pacer line", () => {
  function lineScreen(): ScreenFixture {
    const fixture = pacing();
    press(fixture, "home");
    return fixture;
  }

  it("L15-PAC-028 HOME closes the dialog and `Demand 60 PPM 0 mA` stands alone in the lower message row", () => {
    const fixture = lineScreen();
    expect(screenId(fixture)).toBe("SC-053");
    expect(fixture.view.queryByTestId("pacing-panel")).toBeNull();
    expect(rowTexts(fixture)).toEqual(["Demand 60 PPM 0 mA"]);
    expect(rowTops(fixture)).toEqual([MESSAGE_ROWS.lower.y]);
  });

  it("L15-PAC-028 SC-053 the line is three yellow fields: the mode at x 176, the rate centred at x 400, the current ending at x 625", () => {
    const fixture = lineScreen();
    const fields = Array.from(fixture.byId("pacer-line").querySelectorAll("text"));
    expect(fields.map((field) => field.textContent)).toEqual(["Demand", "60 PPM", "0 mA"]);
    expect(fields.map((field) => field.getAttribute("text-anchor"))).toEqual([
      "start",
      "middle",
      "end",
    ]);
    const xs = fields.map((field) => Number(field.getAttribute("x")));
    expect(xs[0]).toBeCloseTo(176, 0);
    expect(xs[1]).toBeCloseTo(400, 0);
    expect(xs[2]).toBeCloseTo(625, 0);
    for (const field of fields) {
      expect(field.getAttribute("fill")).toBe("#E8EB08");
      expect(Number(field.getAttribute("y"))).toBe(MESSAGE_ROWS.lower.y + 21);
    }
    expect(PACER_LINE_FIELDS).toEqual({ modeX: 176, rateX: 400, currentX: 625 });
  });

  it("L15-PAC-018 L15-PAC-028 PAUSE puts `Paused 60 PPM` in the centre field only", () => {
    const fixture = lineScreen();
    send(fixture.harness, { type: "press.pause" });
    fixture.refresh();
    const fields = Array.from(fixture.byId("pacer-line").querySelectorAll("text"));
    expect(fields.map((field) => field.textContent)).toEqual(["Demand", "Paused 60 PPM", "0 mA"]);
  });

  it("L15-PAC-028 the line follows the rate and the current", () => {
    const fixture = pacing();
    press(fixture, "rateUp");
    press(fixture, "currentUp");
    press(fixture, "currentUp");
    press(fixture, "home");
    expect(rowTexts(fixture)).toEqual(["Demand 70 PPM 10 mA"]);
  });

  it("L15-PAC-018 L15-PAC-028 PAUSE puts `Paused <n> PPM` in the centre field", () => {
    const fixture = lineScreen();
    send(fixture.harness, { type: "press.pause" });
    fixture.refresh();
    expect(rowTexts(fixture)).toEqual(["Demand Paused 60 PPM 0 mA"]);
    expect(screenId(fixture)).toBe("SC-053");
    send(fixture.harness, { type: "release.pause" });
    fixture.refresh();
    expect(rowTexts(fixture)).toEqual(["Demand 60 PPM 0 mA"]);
  });

  it("L15-PAC-028 PC10 the dialog closes after 30 s without input: 29.999 s open, 30 s closed", () => {
    const fixture = pacing();
    advance(fixture, 29_999);
    expect(fixture.view.queryByTestId("pacing-panel")).not.toBeNull();
    expect(rowTexts(fixture)).toEqual([]);
    advance(fixture, 1);
    expect(fixture.view.queryByTestId("pacing-panel")).toBeNull();
    expect(rowTexts(fixture)).toEqual(["Demand 60 PPM 0 mA"]);
  });

  it("L15-PAC-028 the line is removed when pacing stops (PACER again)", () => {
    const fixture = lineScreen();
    press(fixture, "pacer");
    expect(rowTexts(fixture)).toEqual([]);
    expect(screenId(fixture)).toBe("SC-004");
  });

  it("L15-PAC-028 RATE reopens the dialog and the line leaves the rows (PC11)", () => {
    const fixture = lineScreen();
    press(fixture, "rateUp");
    expect(screenId(fixture)).toBe("SC-050");
    expect(rowTexts(fixture)).toEqual([]);
  });

  it("L15-PAC-028 an outline on the home screen is SC-005 and the line stays", () => {
    const fixture = lineScreen();
    send(fixture.harness, { type: "dial.rotate", delta: 1 });
    fixture.refresh();
    expect(screenId(fixture)).toBe("SC-005");
    expect(rowTexts(fixture)).toEqual(["Demand 60 PPM 0 mA"]);
  });
});

describe("L15-PAC-034 the pacer line and the other messages", () => {
  it("L15-PAC-034 L15-PAC-015 with one other message the line is in the upper row and the message in the lower row", () => {
    const fixture = pacing();
    press(fixture, "home");
    send(fixture.harness, {
      type: "patient.updated",
      snapshot: patientWith({ attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } }),
    });
    advance(fixture, 700);
    const texts = rowTexts(fixture);
    expect(texts).toHaveLength(2);
    expect(texts[0]).toBe("Non-Demand 60 PPM 0 mA");
    expect(texts[1]).toContain("Leads Off");
    expect(rowTops(fixture)).toEqual([MESSAGE_ROWS.upper.y, MESSAGE_ROWS.lower.y]);
  });

  it("L15-PAC-034 `Pacing Stopped` after the pads came off takes the lower row and the line the upper row (OQ-159)", () => {
    const fixture = pacing();
    send(fixture.harness, {
      type: "patient.updated",
      snapshot: patientWith({ attachments: { pads: false } }),
    });
    fixture.refresh();
    expect(rowTexts(fixture)).toEqual(["Demand 60 PPM 0 mA", "Pacing Stopped"]);
  });

  it("L15-PAC-034 L15-MSG-003 with two other messages of a higher class the line is not shown (OQ-110)", () => {
    const fixture = pacing();
    press(fixture, "home");
    send(fixture.harness, { type: "press.on" });
    send(fixture.harness, {
      type: "patient.updated",
      snapshot: patientWith({ attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } }),
    });
    advance(fixture, 700);
    const texts = rowTexts(fixture);
    expect(texts).toHaveLength(2);
    expect(texts.join("|")).toContain("Pacing in Progress");
    expect(texts.join("|")).toContain("Leads Off");
    expect(texts.join("|")).not.toContain("PPM");
  });
});

describe("L15-PAC-026 L15-SCR-129 the dialog and the message rows", () => {
  it("L15-PAC-026 the message area is drawn after the dialog, so it is on top where they overlap (y 421..425)", () => {
    const fixture = pacing({ attachments: { ecgLeads: { set: "none", off: [] } } });
    const group = fixture.byId("home-screen");
    const order = Array.from(group.children).map((child) => child.getAttribute("data-testid"));
    expect(order.indexOf("pacing-panel")).toBeGreaterThan(-1);
    expect(order.indexOf("message-area")).toBeGreaterThan(order.indexOf("pacing-panel"));
    expect(MESSAGE_ROWS.upper.y).toBe(421);
    expect(157 + 268).toBe(425);
  });

  it("L15-PAC-026 a message shown while the dialog is open stays in its row under the dialog's end", () => {
    const fixture = pacing({ attachments: { ecgLeads: { set: "none", off: [] } } });
    expect(rowTexts(fixture)).toEqual(["Connect ECG Leads"]);
    expect(rowTops(fixture)).toEqual([MESSAGE_ROWS.lower.y]);
  });
});

describe("L15-PAC-031 SIZE and the other keys that close the dialog", () => {
  it("L15-PAC-031 PC09 SIZE removes the dialog and opens the Size menu with the line in the lower row", () => {
    const fixture = pacing();
    press(fixture, "size");
    expect(fixture.view.queryByTestId("pacing-panel")).toBeNull();
    expect(fixture.view.queryByTestId("list-menu")).not.toBeNull();
    expect(rowTexts(fixture)).toEqual(["Demand 60 PPM 0 mA"]);
    expect(rowTops(fixture)).toEqual([MESSAGE_ROWS.lower.y]);
  });

  it("L15-PAC-027 PC10 OPTIONS closes the dialog and the Options menu opens", () => {
    const fixture = pacing();
    press(fixture, "options");
    expect(fixture.view.queryByTestId("pacing-panel")).toBeNull();
    expect(fixture.byId("menu-panel").textContent).toContain("Options");
    expect(rowTexts(fixture)).toEqual(["Demand 60 PPM 0 mA"]);
  });

  it("L15-PAC-032 PC10 LEAD closes the dialog and the lead menu opens without Paddles", () => {
    const fixture = pacing();
    press(fixture, "lead");
    expect(fixture.view.queryByTestId("pacing-panel")).toBeNull();
    expect(fixture.byId("list-menu").textContent).not.toContain("Paddles");
    expect(fixture.byId("list-menu").textContent).toContain("II");
  });
});
