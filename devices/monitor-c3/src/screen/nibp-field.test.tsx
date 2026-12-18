import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";

import { click, dialPress, profileWith, rotate, send } from "../machine/harness.test-support.js";
import { REALISTIC_180_MS } from "../machine/nibp-rig.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { fieldRect } from "./geometry.js";
import { monitoredScreen } from "./monitoring-screen-rig.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const CUFFED = {
  attachments: { nibpCuff: true },
  vitals: { systolic: 123, diastolic: 83 },
} as const;

function fieldOf(screen: MonitoredScreen): Element {
  const found = screen.view.container.querySelector(
    "[data-testid='parameter-field'][data-field='parameter4']",
  );
  if (found === null) {
    throw new Error("No NIBP field");
  }
  return found;
}

/** The texts of the field without the R-wave indicator, which is on in the factory setup. */
function textsOf(screen: MonitoredScreen): readonly string[] {
  return [...fieldOf(screen).querySelectorAll("text")]
    .map((text) => text.textContent)
    .filter((content) => content !== "R-wave");
}

function textElement(screen: MonitoredScreen, content: string): Element {
  const found = [...fieldOf(screen).querySelectorAll("text")].find(
    (text) => text.textContent === content,
  );
  if (found === undefined) {
    throw new Error(`No text ${content} in the NIBP field`);
  }
  return found;
}

function starsOf(screen: MonitoredScreen): readonly boolean[] {
  return [...fieldOf(screen).querySelectorAll("[data-symbol='star']")].map(
    (star) => star.getAttribute("data-filled") === "true",
  );
}

/** Opens the user interface and takes one result of 123/83 (36.7 s and the lockout). */
function takeResult(screen: MonitoredScreen): void {
  click(screen.harness, "soft6");
  click(screen.harness, "soft6");
  screen.harness.clock.advanceBy(REALISTIC_180_MS);
  screen.refresh();
}

describe("the NIBP field without a result", () => {
  it("C3-NBP-018 shows the label NIBP, the unit mmHg, --/--, (--) and three outline stars, and no limits column", () => {
    const screen = monitoredScreen(CUFFED);
    expect(textsOf(screen)).toEqual(["NIBP", "--/--", "(--)", "mmHg"]);
    expect(starsOf(screen)).toEqual([false, false, false]);
    expect(fieldOf(screen).querySelector("[data-testid='nibp-no-value']")).not.toBeNull();
    expect(fieldOf(screen).querySelector("[data-symbol='bell-off']")).not.toBeNull();
    expect(fieldOf(screen).querySelectorAll("text[text-anchor='end']")).toHaveLength(0);
  });

  it("C3-NBP-019 OQ-536 draws the three stars as outlines in the field colour: ☆☆☆ means no measurement or no quality", () => {
    const screen = monitoredScreen(CUFFED);
    for (const star of fieldOf(screen).querySelectorAll("[data-symbol='star']")) {
      expect(star.getAttribute("fill")).toBe("none");
      expect(star.getAttribute("stroke")).toBe(SCREEN_THEME.inverted.nibp);
    }
  });

  it("C3-SCR-023 places the stars of 11 px at x +84..+122, y +27..+37 of the field", () => {
    const screen = monitoredScreen(CUFFED);
    const rect = fieldRect("parameter4");
    const boxes = [...fieldOf(screen).querySelectorAll("[data-symbol='star']")].map((star) => {
      const xs = (star.getAttribute("points") ?? "")
        .split(" ")
        .map((point) => Number(point.split(",")[0]));
      const ys = (star.getAttribute("points") ?? "")
        .split(" ")
        .map((point) => Number(point.split(",")[1]));
      return [
        Math.floor(Math.min(...xs)) - rect.x,
        Math.ceil(Math.max(...xs)) - rect.x,
        Math.floor(Math.min(...ys)) - rect.y,
        Math.ceil(Math.max(...ys)) - rect.y,
      ];
    });
    expect(boxes.at(0)?.[0]).toBeGreaterThanOrEqual(84);
    expect(boxes.at(-1)?.[1]).toBeLessThanOrEqual(122);
    for (const box of boxes) {
      expect(box[2]).toBeGreaterThanOrEqual(26);
      expect(box[3]).toBeLessThanOrEqual(38);
    }
  });
});

describe("the NIBP field with a result", () => {
  it("C3-NBP-010 C3-SCR-023 shows <sys>/<dia> without spaces centred at x +73 with 14 px digits at y +6..+19, and (<MAP>) at x +48 with 14 px digits at y +25..+38", () => {
    const screen = monitoredScreen(CUFFED);
    takeResult(screen);
    expect(textsOf(screen)).toEqual(["NIBP", "123/83", "(96)", "mmHg"]);
    const rect = fieldRect("parameter4");
    const pressure = textElement(screen, "123/83");
    expect([
      Number(pressure.getAttribute("x")) - rect.x,
      Number(pressure.getAttribute("y")) - rect.y,
    ]).toEqual([73, 20]);
    expect(pressure.getAttribute("font-size")).toBe("19");
    expect(pressure.getAttribute("text-anchor")).toBe("middle");
    const mean = textElement(screen, "(96)");
    expect([
      Number(mean.getAttribute("x")) - rect.x,
      Number(mean.getAttribute("y")) - rect.y,
    ]).toEqual([48, 39]);
    expect(mean.getAttribute("font-size")).toBe("19");
  });

  it("C3-NBP-019 C3-NBP-020 shows ★★★ for a result without motion and noise and ★★☆ with motion", () => {
    const clean = monitoredScreen(CUFFED);
    takeResult(clean);
    expect(starsOf(clean)).toEqual([true, true, true]);
    cleanup();
    const moving = monitoredScreen({ ...CUFFED, flags: { motion: true } });
    takeResult(moving);
    expect(starsOf(moving)).toEqual([true, true, false]);
  });

  it("C3-SCR-035 the values stay until the next result, also during a measurement and in every mode", () => {
    const screen = monitoredScreen(CUFFED);
    takeResult(screen);
    screen.harness.clock.advanceBy(5000);
    click(screen.harness, "soft6");
    screen.harness.clock.advanceBy(10_000);
    screen.refresh();
    expect(textsOf(screen)).toContain("123/83");
    click(screen.harness, "soft7");
    click(screen.harness, "aed");
    screen.harness.clock.advanceBy(2000);
    screen.refresh();
    expect(textsOf(screen)).toContain("123/83");
    expect(starsOf(screen)).toEqual([true, true, true]);
  });

  it("C3-NBP-008 shows nothing of the cuff pressure in the field while a measurement runs", () => {
    const screen = monitoredScreen(CUFFED);
    click(screen.harness, "soft6");
    click(screen.harness, "soft6");
    screen.harness.clock.advanceBy(6000);
    screen.refresh();
    expect(textsOf(screen)).toEqual(["NIBP", "--/--", "(--)", "mmHg"]);
    expect(starsOf(screen)).toEqual([false, false, false]);
  });

  it("C3-NBP-022 C3-NBP-019 shows --/--, (--) and ☆☆☆ after a failure, also when there was a result before", () => {
    const screen = monitoredScreen(CUFFED);
    takeResult(screen);
    screen.harness.clock.advanceBy(5000);
    send(screen.harness, { type: "server.nibpFailNext", kind: "motion" });
    click(screen.harness, "soft6");
    screen.harness.clock.advanceBy(30_788);
    screen.refresh();
    expect(textsOf(screen)).toEqual(["NIBP", "--/--", "(--)", "mmHg"]);
    expect(starsOf(screen)).toEqual([false, false, false]);
  });
});

describe("the context menu of the NIBP field", () => {
  it("C3-NBP-026 C3-SCR-052 opens with NIBP highlighted over the field, Alarm ON and Autolimits greyed", () => {
    const screen = monitoredScreen(CUFFED);
    rotate(screen.harness, 1, 8);
    dialPress(screen.harness);
    screen.refresh();
    const menu = screen.byId("context-menu");
    expect([...menu.querySelectorAll("text")].map((text) => text.textContent)).toEqual([
      "NIBP",
      "Alarm ON",
      "Autolimits",
    ]);
    expect(screen.harness.actor.getSnapshot().context.ui.menu).toMatchObject({
      field: "parameter4",
      row: 0,
    });
  });
});

describe("the interval mode in the NIBP field", () => {
  it("C3-NBP-016 shows the countdown --:-- in bold between the label and the unit and the clock symbol in place of the crossed bell", () => {
    const screen = monitoredScreen(CUFFED);
    click(screen.harness, "soft6");
    click(screen.harness, "soft4");
    screen.refresh();
    expect(textsOf(screen)).toEqual(["NIBP", "--/--", "(--)", "--:--", "mmHg"]);
    const countdown = textElement(screen, "--:--");
    const rect = fieldRect("parameter4");
    expect(countdown.getAttribute("font-size")).toBe("13");
    expect(Number(countdown.getAttribute("x")) - rect.x).toBe(3);
    expect(Number(countdown.getAttribute("y")) - rect.y).toBe(29);
    expect(fieldOf(screen).querySelector("[data-symbol='clock']")).not.toBeNull();
    expect(fieldOf(screen).querySelector("[data-symbol='bell-off']")).toBeNull();
  });

  it("C3-NBP-016 C3-ALM-004 swaps the clock symbol and the crossed bell every second", () => {
    const screen = monitoredScreen(CUFFED);
    click(screen.harness, "soft6");
    click(screen.harness, "soft4");
    const seen: string[] = [];
    for (let second = 0; second < 4; second += 1) {
      screen.refresh();
      seen.push(fieldOf(screen).querySelector("[data-symbol='clock']") === null ? "bell" : "clock");
      screen.harness.clock.advanceBy(1000);
    }
    expect(seen).toEqual(["clock", "bell", "clock", "bell"]);
    click(screen.harness, "soft4");
    screen.refresh();
    expect(fieldOf(screen).querySelector("[data-symbol='bell-off']")).not.toBeNull();
    expect(textsOf(screen)).not.toContain("--:--");
  });

  it("C3-NBP-014 counts the countdown MM:SS down in the field in 1 s steps after a measurement of the interval", () => {
    const screen = monitoredScreen(CUFFED);
    click(screen.harness, "soft6");
    click(screen.harness, "soft4");
    click(screen.harness, "soft6");
    screen.harness.clock.advanceBy(REALISTIC_180_MS);
    screen.refresh();
    expect(textsOf(screen)).toContain("04:24");
    screen.harness.clock.advanceBy(1275);
    screen.refresh();
    expect(textsOf(screen)).toContain("04:22");
  });
});

describe("the R-wave indicator in the NIBP field", () => {
  it("C3-NBP-024 C3-SET-074 OQ-633 shows the framed R-wave while the setup field is on and the lead of the upper curve field is valid", () => {
    const screen = monitoredScreen(CUFFED);
    expect(monitorC3FactoryProfile.nibp.rWaveGating).toBe(true);
    expect(fieldOf(screen).querySelector("[data-testid='nibp-field-indicator']")).not.toBeNull();
    expect(textElement(screen, "R-wave").getAttribute("font-size")).toBe("7");
  });

  it("C3-NBP-024 C3-SCR-023 keeps the frame of the indicator of 31 x 7 px and every part of the field inside the field rectangle (OQ-759)", () => {
    const screen = monitoredScreen(CUFFED);
    takeResult(screen);
    const rect = fieldRect("parameter4");
    const frame = fieldOf(screen).querySelector("[data-testid='nibp-field-indicator'] rect");
    expect(["x", "y", "width", "height"].map((name) => Number(frame?.getAttribute(name)))).toEqual([
      rect.x + 90.5,
      rect.y + 39.5,
      30,
      6,
    ]);
    for (const point of fieldOf(screen).querySelectorAll("polygon")) {
      for (const pair of (point.getAttribute("points") ?? "").split(" ")) {
        const [x = 0, y = 0] = pair.split(",").map(Number);
        expect(x).toBeGreaterThanOrEqual(rect.x);
        expect(x).toBeLessThanOrEqual(rect.x + rect.width);
        expect(y).toBeGreaterThanOrEqual(rect.y);
        expect(y).toBeLessThanOrEqual(rect.y + rect.height);
      }
    }
  });

  it("C3-NBP-024 C3-SET-074 hides the indicator when the setup field is off", () => {
    const screen = monitoredScreen(CUFFED, {
      setup: profileWith({ nibp: { rWaveGating: false } }),
    });
    expect(fieldOf(screen).querySelector("[data-testid='nibp-field-indicator']")).toBeNull();
  });

  it("C3-NBP-024 hides the indicator when the lead of the upper curve field is not valid", () => {
    const screen = monitoredScreen({
      ...CUFFED,
      attachments: { ...CUFFED.attachments, ecgLeads: { set: "none", off: [] } },
    });
    expect(fieldOf(screen).querySelector("[data-testid='nibp-field-indicator']")).toBeNull();
  });
});
