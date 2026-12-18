import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { powerOn, send } from "../machine/harness.test-support.js";
import { tap } from "../machine/therapy-rig.test-support.js";
import { pressDial, pressTwelveLead, turnDial } from "../machine/twelve-lead-rig.test-support.js";
import { MENU_PANEL } from "./panel-layout.js";
import { patientWith } from "./patient.test-support.js";
import { renderScreen } from "./screen.test-support.js";
import {
  PROMPT_LAYOUT,
  fadeInOpacity,
  fadeOutOpacity,
  valueCellWidth,
} from "./twelve-lead-prompt.js";

import type { ScreenFixture } from "./screen.test-support.js";

afterEach(cleanup);

/** A powered-on screen over a 12-lead cable. */
function promptScreen(locale = "en"): ScreenFixture {
  const patient = patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } });
  const fixture = renderScreen({ locale, patient });
  send(fixture.harness, { type: "patient.updated", snapshot: patient });
  powerOn(fixture.harness);
  fixture.harness.clock.advanceBy(3000);
  return fixture;
}

/** A screen whose age prompt has been open for `afterMs` and has faded in. */
function agePromptScreen(locale = "en"): ScreenFixture {
  const fixture = promptScreen(locale);
  pressTwelveLead(fixture.harness);
  fixture.harness.clock.advanceBy(1000 + 300);
  fixture.refresh();
  return fixture;
}

function panelTexts(fixture: ScreenFixture): readonly string[] {
  return [...fixture.byId("menu-panel").querySelectorAll("text")].map(
    (element) => element.textContent,
  );
}

function cellWidth(fixture: ScreenFixture): number {
  return Number(fixture.byId("prompt-cell").getAttribute("width"));
}

function opacityOf(fixture: ScreenFixture): number {
  return Number(fixture.byId("twelve-lead-prompt").getAttribute("opacity"));
}

describe("the age prompt (SC-150)", () => {
  it("L15-L12-003 SC-150 shows the title, the line, the cell --- and the footer in the menu panel", () => {
    const fixture = agePromptScreen();
    expect(panelTexts(fixture)).toEqual([
      "12-Lead / Age",
      "Enter Patient Age",
      "---",
      "Rotate Speed Dial to select",
    ]);
  });

  it("L15-L12-003 L15-SCR-120 the panel is 477 x 269 px at x 163, y 155, as every menu panel", () => {
    const fixture = agePromptScreen();
    const panel = fixture.byId("menu-panel");
    expect(panel.getAttribute("transform")).toBe(
      `translate(${String(MENU_PANEL.x)} ${String(MENU_PANEL.y)})`,
    );
    const frame = panel.querySelector("rect");
    expect(frame?.getAttribute("width")).toBe("477");
    expect(frame?.getAttribute("height")).toBe("269");
  });

  it("L15-L12-003 SC-150 the white strip lies over the second row and the navy cell is centred in it", () => {
    const fixture = agePromptScreen();
    const strip = fixture.byId("prompt-strip");
    expect(strip.getAttribute("fill")).toBe("#FFFFFF");
    expect(strip.getAttribute("x")).toBe("13");
    expect(strip.getAttribute("width")).toBe("452");
    expect(strip.getAttribute("y")).toBe("78");
    const cell = fixture.byId("prompt-cell");
    expect(cell.getAttribute("fill")).toBe("#2A3686");
    const centre = Number(cell.getAttribute("x")) + cellWidth(fixture) / 2;
    expect(centre).toBe(PROMPT_LAYOUT.strip.x + PROMPT_LAYOUT.strip.width / 2);
  });

  it("L15-L12-003 AQ05 the first detent shows 50 and the next one 51", () => {
    const fixture = agePromptScreen();
    turnDial(fixture.harness, 1);
    fixture.refresh();
    expect(panelTexts(fixture)[2]).toBe("50");
    turnDial(fixture.harness, 1);
    fixture.refresh();
    expect(panelTexts(fixture)[2]).toBe("51");
  });

  it("L15-L12-003 SC-150 the title is in the language of the device", () => {
    const fixture = agePromptScreen("cs");
    expect(panelTexts(fixture)[0]).toBe("12 svodů / Věk");
  });

  it("L15-L12-003 L15-SCR-051 the vital column is drawn with the prompt and the panel ends at the right edge of the screen area", () => {
    const fixture = agePromptScreen();
    expect(fixture.byId("vital-column").textContent).toContain("HR");
    expect(MENU_PANEL.x + MENU_PANEL.width).toBe(640);
  });
});

describe("the sex prompt (SC-151)", () => {
  function sexPromptScreen(): ScreenFixture {
    const fixture = agePromptScreen();
    pressDial(fixture.harness);
    fixture.harness.clock.advanceBy(300);
    fixture.refresh();
    return fixture;
  }

  it("L15-L12-003 SC-151 shows the title, the line, the cell --- and the footer", () => {
    const fixture = sexPromptScreen();
    expect(panelTexts(fixture)).toEqual([
      "12-Lead / Sex",
      "Indicate Patient Sex",
      "---",
      "Rotate Speed Dial to select",
    ]);
  });

  it("L15-L12-003 SC-151 OQ-368 the cell widens to the word Female, then to Male", () => {
    const fixture = sexPromptScreen();
    const unset = cellWidth(fixture);
    turnDial(fixture.harness, 1);
    fixture.refresh();
    expect(panelTexts(fixture)[2]).toBe("Female");
    const female = cellWidth(fixture);
    expect(female).toBeGreaterThan(unset);
    turnDial(fixture.harness, 1);
    fixture.refresh();
    expect(panelTexts(fixture)[2]).toBe("Male");
    expect(cellWidth(fixture)).toBeLessThan(female);
    expect(cellWidth(fixture)).toBeGreaterThan(unset);
  });

  it("L15-L12-003 SC-151 the words are in the language of the device", () => {
    const fixture = promptScreen("cs");
    pressTwelveLead(fixture.harness);
    fixture.harness.clock.advanceBy(1000);
    pressDial(fixture.harness);
    turnDial(fixture.harness, 1);
    fixture.harness.clock.advanceBy(300);
    fixture.refresh();
    expect(panelTexts(fixture)).toEqual([
      "12 svodů / Pohlaví",
      "Zadejte pohlaví pacienta",
      "Žena",
      "Vyberte otáčením Speed Dial",
    ]);
  });
});

describe("the value cell (OQ-370)", () => {
  it("L15-L12-003 OQ-370 the cell is the text width plus 16 px and never narrower than the cell of ---", () => {
    const unset = valueCellWidth("---");
    expect(valueCellWidth("5")).toBe(unset);
    expect(valueCellWidth("50")).toBeGreaterThanOrEqual(unset);
    expect(valueCellWidth("120")).toBeGreaterThan(unset);
    expect(valueCellWidth("Female")).toBeGreaterThan(valueCellWidth("Male"));
    expect(valueCellWidth("Male")).toBeGreaterThan(unset);
  });

  it("L15-L12-003 OQ-370 the cell of --- is 16 px wider than three hyphens of the 25 px face", () => {
    // Three advances of 0.295 em at 25 px (22.1 px) and two letter spacings of -0.175 px.
    expect(valueCellWidth("---")).toBe(38);
  });
});

describe("the fade of the prompts (UI14)", () => {
  it("L15-L12-003 UI14 the opacity ramps from 0 to 1 over 300 ms and back", () => {
    expect(fadeInOpacity(1000, 1000)).toBe(0);
    expect(fadeInOpacity(1000, 1150)).toBeCloseTo(0.5, 6);
    expect(fadeInOpacity(1000, 1300)).toBe(1);
    expect(fadeInOpacity(1000, 5000)).toBe(1);
    expect(fadeInOpacity(1000, 900)).toBe(0);
    expect(fadeOutOpacity(1000, 1000)).toBe(1);
    expect(fadeOutOpacity(1000, 1150)).toBeCloseTo(0.5, 6);
    expect(fadeOutOpacity(1000, 1300)).toBe(0);
  });

  it("L15-L12-003 UI14 the age prompt is half opaque 150 ms after it opens and opaque after 300 ms", () => {
    const fixture = promptScreen();
    pressTwelveLead(fixture.harness);
    fixture.harness.clock.advanceBy(1000);
    fixture.refresh();
    expect(opacityOf(fixture)).toBe(0);
    fixture.harness.clock.advanceBy(150);
    fixture.refresh();
    expect(opacityOf(fixture)).toBeCloseTo(0.5, 6);
    fixture.harness.clock.advanceBy(150);
    fixture.refresh();
    expect(opacityOf(fixture)).toBe(1);
  });

  it("L15-L12-003 UI14 a closed prompt fades out over 300 ms and then nothing is drawn", () => {
    const fixture = agePromptScreen();
    send(fixture.harness, { type: "press.home" });
    fixture.harness.clock.advanceBy(150);
    fixture.refresh();
    expect(opacityOf(fixture)).toBeCloseTo(0.5, 6);
    expect(panelTexts(fixture)[1]).toBe("Enter Patient Age");
    fixture.harness.clock.advanceBy(150);
    fixture.refresh();
    expect(fixture.view.queryByTestId("twelve-lead-prompt")).toBeNull();
  });

  it("L15-L12-003 UI14 no prompt fades under another menu", () => {
    const fixture = agePromptScreen();
    tap(fixture.harness, "options");
    fixture.harness.clock.advanceBy(100);
    fixture.refresh();
    expect(fixture.view.queryByTestId("twelve-lead-prompt")).toBeNull();
    expect(panelTexts(fixture)[0]).toBe("Options");
  });

  it("L15-L12-003 UI14 the age prompt fades out under the sex prompt that fades in", () => {
    const fixture = agePromptScreen();
    pressDial(fixture.harness);
    fixture.harness.clock.advanceBy(150);
    fixture.refresh();
    const prompts = fixture.view.getAllByTestId("twelve-lead-prompt");
    expect(prompts).toHaveLength(2);
    expect(prompts.map((prompt) => Number(prompt.getAttribute("opacity")))).toEqual([
      expect.closeTo(0.5, 6),
      expect.closeTo(0.5, 6),
    ]);
  });
});
