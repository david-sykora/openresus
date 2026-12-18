import { fireEvent, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { attachedPatient, patientWith } from "./patient.test-support.js";
import {
  LANDSCAPE_HOST,
  PORTRAIT_HOST,
  cleanupScreens,
  renderScreen,
} from "./render.test-support.js";
import { LANDSCAPE_LAYOUT, PORTRAIT_LAYOUT } from "./screen/layout.js";
import { regionOf } from "./screen/regions.js";

import type { RenderedScreen } from "./render.test-support.js";
import type { StageLayout } from "./screen/layout.js";

afterEach(cleanupScreens);

/** The regions of the NIBP row whose rectangles never change (G1-NBP-016). */
const NIBP_REGIONS = [
  "nibp.row",
  "nibp.name",
  "nibp.button",
  "nibp.status",
  "nibp.bar",
  "nibp.label",
  "nibp.number",
  "nibp.mean",
] as const;

const STAGES: readonly (readonly [string, typeof LANDSCAPE_HOST, StageLayout])[] = [
  ["landscape", LANDSCAPE_HOST, LANDSCAPE_LAYOUT],
  ["portrait", PORTRAIT_HOST, PORTRAIT_LAYOUT],
];

/** The element at a region. */
function at(screen: RenderedScreen, region: string): HTMLElement {
  const element = screen.container.querySelector<HTMLElement>(`[data-region="${region}"]`);
  if (element === null) {
    throw new Error(`No element at ${region}`);
  }
  return element;
}

/** The inline boxes of the NIBP regions: position and size as the layout table gave them. */
function boxes(screen: RenderedScreen): readonly string[] {
  return NIBP_REGIONS.map((region) => {
    const { left, top, width, height } = at(screen, region).style;
    return `${region} ${left} ${top} ${width} ${height}`;
  });
}

/** The width of the fill of the cuff bar in px. */
function fillOf(screen: RenderedScreen): number {
  const fill = at(screen, "nibp.bar").querySelector<HTMLElement>("span");
  return Number.parseFloat(fill?.style.width ?? "NaN");
}

/** The texts of the row: button, status, label, number, mean. */
function textsOf(screen: RenderedScreen): readonly string[] {
  return ["nibp.button", "nibp.status", "nibp.label", "nibp.number", "nibp.mean"].map(
    (region) => at(screen, region).textContent,
  );
}

/** A screen with the cuff attached. */
function withCuff(language: "en" | "cs" | "uk", host = LANDSCAPE_HOST): RenderedScreen {
  const screen = renderScreen(language, host);
  screen.host.setPatient(attachedPatient());
  return screen;
}

/** Presses the NIBP button. */
function press(screen: RenderedScreen): void {
  fireEvent.click(at(screen, "nibp.button"));
}

describe("MonitorG1 NIBP row", () => {
  it.each(STAGES)(
    "G1-NBP-001 G1-NBP-016 G1-STG-014 the %s rectangles of the name, button, status, bar, label, number and mean line are the same in every phase, with and without the cuff",
    (_name, host, layout) => {
      const screen = withCuff("cs", host);
      const idle = boxes(screen);
      expect(idle).toEqual(
        NIBP_REGIONS.map((region) => {
          const { x, y, width, height } = regionOf(layout, region);
          const origin = region === "nibp.row" ? { x: 0, y: 0 } : regionOf(layout, "nibp.row");
          return `${region} ${String(x - origin.x)}px ${String(y - origin.y)}px ${String(width)}px ${String(height)}px`;
        }),
      );
      press(screen);
      screen.host.clock.advanceBy(1_000);
      expect(boxes(screen)).toEqual(idle);
      screen.host.clock.advanceBy(1_100);
      expect(boxes(screen)).toEqual(idle);
      screen.host.clock.advanceBy(1_800);
      expect(textsOf(screen)[1]).toBe("Poslední měření");
      expect(boxes(screen)).toEqual(idle);
      screen.host.emit({ type: "setNextNibpFailure", kind: "motion" });
      press(screen);
      screen.host.clock.advanceBy(3_900);
      expect(textsOf(screen)[1]).toBe("Měření selhalo");
      expect(boxes(screen)).toEqual(idle);
      screen.host.setPatient(patientWith());
      expect(textsOf(screen)[1]).toBe("Připojte manžetu");
      expect(boxes(screen)).toEqual(idle);
    },
  );

  it("G1-NBP-001 G1-NBP-003 G1-NBP-009 the button is Measure BP until it is pressed, then Cancel until the end or the cancel, and its text changes in the frame of the press", () => {
    const screen = withCuff("cs");
    const view = within(screen.container);
    expect(view.getByRole("button", { name: "Změřit tlak" })).toHaveProperty("disabled", false);
    press(screen);
    expect(view.queryByRole("button", { name: "Změřit tlak" })).toBeNull();
    expect(view.getByRole("button", { name: "Zrušit měření" })).toHaveProperty("disabled", false);
    screen.host.clock.advanceBy(500);
    press(screen);
    expect(view.getByRole("button", { name: "Změřit tlak" })).toBeTruthy();
    expect(textsOf(screen)).toEqual(["Změřit tlak", "Měří se jen na vyžádání", "mmHg", "–/–", ""]);
    press(screen);
    screen.host.clock.advanceBy(3_900);
    expect(view.getByRole("button", { name: "Změřit tlak" })).toBeTruthy();
  });

  it("G1-NBP-006 G1-SCR-020 while it runs the texts are the cuff texts and the bar fill is the cuff pressure / 180 of the bar width in whole px", () => {
    const screen = withCuff("cs");
    expect(fillOf(screen)).toBe(0);
    press(screen);
    expect(textsOf(screen)).toEqual(["Zrušit měření", "Náběh manžety…", "Manžeta mmHg", "0", ""]);
    expect(fillOf(screen)).toBe(0);
    screen.host.clock.advanceBy(50);
    expect(textsOf(screen)[3]).toBe("4");
    expect(fillOf(screen)).toBe(11);
    screen.host.clock.advanceBy(1_000);
    expect(textsOf(screen)).toEqual(["Zrušit měření", "Náběh manžety…", "Manžeta mmHg", "84", ""]);
    expect(fillOf(screen)).toBe(224);
    screen.host.clock.advanceBy(1_050);
    expect(textsOf(screen)).toEqual(["Zrušit měření", "Měření…", "Manžeta mmHg", "168", ""]);
    expect(fillOf(screen)).toBe(448);
    expect(at(screen, "nibp.bar").getAttribute("aria-hidden")).toBe("true");
  });

  it("G1-SCR-020 in the portrait stage the fill is the cuff pressure / 180 of the 228 px bar", () => {
    const screen = withCuff("cs", PORTRAIT_HOST);
    press(screen);
    screen.host.clock.advanceBy(2_100);
    expect(fillOf(screen)).toBe(213);
    screen.host.clock.advanceBy(1_800);
    expect(fillOf(screen)).toBe(0);
  });

  it.each(STAGES)(
    "G1-NBP-007 G1-NBP-010 G1-NBP-012 the %s done row shows sys/dia with the mean line and an empty bar, the failed row –/– with no mean line",
    (_name, host) => {
      const screen = withCuff("cs", host);
      expect(textsOf(screen)).toEqual([
        "Změřit tlak",
        "Měří se jen na vyžádání",
        "mmHg",
        "–/–",
        "",
      ]);
      press(screen);
      screen.host.clock.advanceBy(3_900);
      expect(textsOf(screen)).toEqual([
        "Změřit tlak",
        "Poslední měření",
        "mmHg",
        "120/80",
        "Střední (93)",
      ]);
      expect(fillOf(screen)).toBe(0);
      screen.host.emit({ type: "failNibpNow", kind: "motion" });
      expect(textsOf(screen)[1]).toBe("Poslední měření");
      press(screen);
      screen.host.emit({ type: "failNibpNow", kind: "motion" });
      expect(textsOf(screen)).toEqual(["Změřit tlak", "Měření selhalo", "mmHg", "–/–", ""]);
      expect(fillOf(screen)).toBe(0);
    },
  );

  it("G1-NBP-007 the number of the mean line is drawn Bold and the rest of the line plain", () => {
    const screen = withCuff("cs");
    press(screen);
    screen.host.clock.advanceBy(3_900);
    const line = at(screen, "nibp.mean");
    expect(line.textContent).toBe("Střední (93)");
    expect(line.querySelectorAll("span").item(1).textContent).toBe("93");
  });

  it("G1-NBP-014 without the cuff the button is disabled and a click does nothing; the status reads Attach the cuff and the value block keeps what the phase shows", () => {
    const screen = renderScreen("cs");
    screen.host.setPatient(patientWith());
    const button = within(screen.container).getByRole("button", { name: "Změřit tlak" });
    expect(button).toHaveProperty("disabled", true);
    fireEvent.click(button);
    expect(textsOf(screen)).toEqual(["Změřit tlak", "Připojte manžetu", "mmHg", "–/–", ""]);
    expect(screen.host.clock.pendingTimerCount()).toBe(0);
    screen.host.setPatient(attachedPatient());
    press(screen);
    screen.host.clock.advanceBy(3_900);
    screen.host.setPatient(patientWith());
    expect(textsOf(screen)).toEqual([
      "Změřit tlak",
      "Připojte manžetu",
      "mmHg",
      "120/80",
      "Střední (93)",
    ]);
    expect(button).toHaveProperty("disabled", true);
    screen.host.setPatient(attachedPatient());
    expect(textsOf(screen)[1]).toBe("Poslední měření");
    expect(button).toHaveProperty("disabled", false);
  });

  it("G1-NBP-015 a cuff detached during the cycle ends it at once: Measure BP disabled, Attach the cuff, –/–, an empty bar", () => {
    const screen = withCuff("cs");
    press(screen);
    screen.host.clock.advanceBy(1_500);
    expect(textsOf(screen)[0]).toBe("Zrušit měření");
    screen.host.setPatient(patientWith());
    expect(textsOf(screen)).toEqual(["Změřit tlak", "Připojte manžetu", "mmHg", "–/–", ""]);
    expect(fillOf(screen)).toBe(0);
    expect(screen.host.actions.at(-1)).toMatchObject({ type: "nibpFailed", kind: "airLeak" });
  });

  it("G1-SCR-033 the running and the result texts are in English and in Ukrainian as well", () => {
    const english = withCuff("en");
    press(english);
    english.host.clock.advanceBy(100);
    expect(textsOf(english)).toEqual(["Cancel", "Inflating cuff…", "Cuff mmHg", "8", ""]);
    english.host.clock.advanceBy(3_800);
    expect(textsOf(english)).toEqual([
      "Measure BP",
      "Last measurement",
      "mmHg",
      "120/80",
      "Mean (93)",
    ]);
    cleanupScreens();
    const ukrainian = withCuff("uk");
    press(ukrainian);
    ukrainian.host.clock.advanceBy(3_900);
    expect(textsOf(ukrainian)[3]).toBe("120/80");
    expect(textsOf(ukrainian)[4]).toContain("93");
  });

  it("G1-PLT-034 G1-PLT-031 the device reports nibp.measuring true while the cuff runs and false again at the end, and nothing in between", () => {
    const screen = withCuff("cs");
    const measuring = (): readonly unknown[] =>
      screen.host.statuses.map((status) => JSON.stringify(status).includes('"measuring":true'));
    const before = screen.host.statuses.length;
    press(screen);
    screen.host.clock.advanceBy(3_900);
    expect(measuring().slice(before)).toEqual([true, false]);
  });

  it("G1-PLT-041 G1-NBP-011 the server commands reach the device: an armed failure fails the next measurement, null clears it, failNibpNow fails the running one", () => {
    const screen = withCuff("cs");
    screen.host.emit({ type: "setNextNibpFailure", kind: "timeOut" });
    screen.host.emit({ type: "setNextNibpFailure", kind: null });
    press(screen);
    screen.host.clock.advanceBy(3_900);
    expect(screen.host.actions.at(-1)).toMatchObject({ type: "nibpMeasured" });
    screen.host.emit({ type: "setNextNibpFailure", kind: "timeOut" });
    press(screen);
    screen.host.clock.advanceBy(3_900);
    expect(screen.host.actions.at(-1)).toMatchObject({ type: "nibpFailed", kind: "timeOut" });
    press(screen);
    screen.host.clock.advanceBy(900);
    screen.host.emit({ type: "failNibpNow", kind: "overpressure" });
    expect(screen.host.actions.at(-1)).toMatchObject({ type: "nibpFailed", kind: "overpressure" });
    expect(screen.host.clock.pendingTimerCount()).toBe(0);
  });
});
