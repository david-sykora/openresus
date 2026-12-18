import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MONITOR_C3_LANGUAGES } from "@openresus/protocol";

import { ECG12_PATIENT } from "../machine/ecg12-rig.test-support.js";
import { click, hold, profileWith, send } from "../machine/harness.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { must, rectView, textOf, textsIn } from "./ecg12/ecg12-dom.test-support.js";
import { ECG12_BAND_TEXT } from "./ecg12/ecg12-layout.js";
import {
  advanceScreen,
  analysingEcg12,
  ecg12Screen,
  dialogEcg12,
  measuredEcg12,
  openEcg12,
  readyEcg12,
} from "./ecg12/ecg12-screen-rig.test-support.js";
import { SOFTKEY_SLOTS, slotCentre, slotSpan } from "./geometry.js";
import { faceClass } from "./ScreenText.js";
import { textWidthPx } from "./text-metrics.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type { SoftkeySlot } from "../menus/softkey-menu.js";
import type { TextView } from "./ecg12/ecg12-dom.test-support.js";
import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const DARK = SCREEN_THEME.inverted;

/** The texts of the band that are not softkey labels: the three of band line 1. */
function line1(screen: MonitoredScreen): readonly TextView[] {
  return textsIn(screen.byId("ecg12-band")).filter((text) => text.y < 456);
}

/** The softkey labels of band line 2 with the slot (1 to 7) they stand in. */
function labels(screen: MonitoredScreen): readonly (readonly [SoftkeySlot, TextView])[] {
  return textsIn(screen.byId("ecg12-band"))
    .filter((text) => text.y >= 456)
    .flatMap((text) => {
      const slot = SOFTKEY_SLOTS.find((entry) => Math.abs(slotCentre(entry) - text.x) < 1);
      if (slot === undefined) {
        throw new Error(
          `The text "${text.content}" of band line 2 stands on no slot (x ${String(text.x)})`,
        );
      }
      return [[slot, text] as const];
    });
}

describe("the band of the diagnostic ECG", () => {
  it("C3-L12-014 is one solid block y 406..479 in softkeyFill with no line at y 406 and none at y 455", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    const rects = [...screen.byId("ecg12-band").querySelectorAll("rect")].map(rectView);
    expect(rects).toEqual([
      { x: 0, y: 406, width: 640, height: 74, fill: DARK.softkeyFill },
      { x: 0, y: 456, width: 640, height: 24, fill: DARK.softkeyFill },
    ]);
  });

  it("C3-L12-014 sets the left text regular from x 14, the centre text bold centred on x 279 with capitals at y 423..437 and the right text regular right-aligned to x 621, all in softkeyText", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    expect(line1(screen)).toEqual([
      {
        content: "6.25 mm/s",
        x: 14,
        y: baselineOf(ECG12_BAND_TEXT.sideCapTop, "text"),
        anchor: "start",
        fill: DARK.softkeyText,
        className: faceClass("regular"),
        size: 15,
      },
      {
        content: "Preview...",
        x: 279,
        y: baselineOf(423, "message"),
        anchor: "middle",
        fill: DARK.softkeyText,
        className: faceClass("bold"),
        size: 21,
      },
      {
        content: "0.05 Hz - 150 Hz",
        x: 622,
        y: baselineOf(ECG12_BAND_TEXT.sideCapTop, "text"),
        anchor: "end",
        fill: DARK.softkeyText,
        className: faceClass("regular"),
        size: 15,
      },
    ]);
  });

  it("C3-L12-015 shows Preview... while the preview fills, Ready for D-ECG from 10 s, no text in the dialog and the analysis, and D-ECG measured when measured", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    const centre = (): string | undefined => line1(screen).at(1)?.content;
    advanceScreen(screen, 9999);
    expect(centre()).toBe("Preview...");
    advanceScreen(screen, 1);
    expect(centre()).toBe("Ready for D-ECG");
    click(screen.harness, "soft6");
    screen.refresh();
    expect(line1(screen).map((text) => text.content)).toEqual(["6.25 mm/s", "0.05 Hz - 150 Hz"]);
    click(screen.harness, "soft6");
    screen.refresh();
    expect(line1(screen).map((text) => text.content)).toEqual(["6.25 mm/s", "0.05 Hz - 150 Hz"]);
    advanceScreen(screen, 2500);
    expect(centre()).toBe("D-ECG measured");
  });

  it("C3-L12-015 C3-L12-023 shows the low pass in use at the right: 150 Hz, 40 Hz after Filter and 150 Hz again", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    const right = (): string | undefined => line1(screen).at(-1)?.content;
    expect(right()).toBe("0.05 Hz - 150 Hz");
    click(screen.harness, "soft5");
    screen.refresh();
    expect(right()).toBe("0.05 Hz - 40 Hz");
    click(screen.harness, "soft5");
    screen.refresh();
    expect(right()).toBe("0.05 Hz - 150 Hz");
  });

  it("C3-L12-016 puts Ampl+, Ampl-, -, -, Filter, Start and Cancel in the slots of C3-SCR-041 and greys Start while Preview... shows", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    expect(labels(screen).map(([slot, text]) => [slot, text.content])).toEqual([
      [1, "Ampl+"],
      [2, "Ampl-"],
      [5, "Filter"],
      [6, "Start"],
      [7, "Cancel"],
    ]);
    const colours = Object.fromEntries(labels(screen).map(([, text]) => [text.content, text.fill]));
    expect(colours).toEqual({
      "Ampl+": DARK.softkeyText,
      "Ampl-": DARK.softkeyText,
      Filter: DARK.softkeyText,
      Start: DARK.softkeyTextGreyed,
      Cancel: DARK.softkeyText,
    });
    expect(labels(screen).every(([, text]) => text.className === faceClass("regular"))).toBe(true);
    expect(labels(screen).every(([, text]) => text.anchor === "middle")).toBe(true);
  });

  it("C3-L12-016 draws Start normally from Ready for D-ECG on", () => {
    const screen = ecg12Screen();
    readyEcg12(screen);
    const start = labels(screen).find(([, text]) => text.content === "Start")?.[1];
    expect(start?.fill).toBe(DARK.softkeyText);
  });

  it("C3-L12-031 C3-L12-029 leaves band line 2 empty in the analysis and shows only OK in slot 6 in the dialog", () => {
    const screen = ecg12Screen();
    dialogEcg12(screen);
    expect(labels(screen).map(([slot, text]) => [slot, text.content])).toEqual([[6, "OK"]]);
    click(screen.harness, "soft6");
    screen.refresh();
    expect(labels(screen)).toEqual([]);
  });

  it("C3-L12-035 shows Config., -, Cont., Send, Print, 22-lead greyed and Cancel when measured", () => {
    const screen = ecg12Screen();
    measuredEcg12(screen);
    expect(labels(screen).map(([slot, text]) => [slot, text.content])).toEqual([
      [1, "Config."],
      [3, "Cont."],
      [4, "Send"],
      [5, "Print"],
      [6, "22-lead"],
      [7, "Cancel"],
    ]);
    const greyed = labels(screen).filter(([, text]) => text.fill === DARK.softkeyTextGreyed);
    expect(greyed.map(([, text]) => text.content)).toEqual(["22-lead"]);
  });

  it("C3-L12-017 draws the light palette: band #0000A5, white text, greyed labels #C5C2C5", () => {
    const screen = ecg12Screen(ECG12_PATIENT, {
      setup: profileWith({ display: { colours: "default" } }),
    });
    openEcg12(screen);
    expect(
      rectView(screen.byId("ecg12-band").querySelector("rect") ?? screen.byId("ecg12-band")).fill,
    ).toBe("#0000A5");
    expect(line1(screen).every((text) => text.fill === "#FFFFFF")).toBe(true);
    expect(textOf(screen.byId("ecg12-band"), "Start").fill).toBe("#C5C2C5");
    expect(textOf(screen.byId("ecg12-band"), "Cancel").fill).toBe("#FFFFFF");
  });

  it("C3-L12-054 draws every text of its list from its key, in English and in Czech", () => {
    const english = ecg12Screen();
    measuredEcg12(english);
    const czech = ecg12Screen(ECG12_PATIENT, { locale: "cs" });
    measuredEcg12(czech);
    expect(textsIn(english.byId("ecg12-band")).map((text) => text.content)).toEqual([
      "6.25 mm/s",
      "D-ECG measured",
      "0.05 Hz - 150 Hz",
      "Config.",
      "Cont.",
      "Send",
      "Print",
      "22-lead",
      "Cancel",
    ]);
    expect(textsIn(czech.byId("ecg12-band")).map((text) => text.content)).toEqual([
      "6,25 mm/s",
      "D-EKG změřeno",
      "0,05 Hz - 150 Hz",
      "Konf.",
      "Pokr.",
      "Odeslat",
      "Tisk",
      "22 svodů",
      "Zrušit",
    ]);
  });
});

/** The centre text stands between the side texts with 8 px to spare and every label inside its slot. */
function expectTextsFit(screen: MonitoredScreen): void {
  const texts = line1(screen);
  const left = must(texts.at(0));
  const centre = must(texts.at(1));
  const right = must(texts.at(-1));
  const leftEnd = left.x + textWidthPx(left.content);
  const rightStart = right.x - textWidthPx(right.content);
  // The bold face is wider than the regular advances of the table: 15 % margin.
  const half = (textWidthPx(centre.content, 21) * 1.15) / 2;
  expect(279 - half).toBeGreaterThan(leftEnd + 8);
  expect(279 + half).toBeLessThan(rightStart - 8);
  labels(screen).forEach(([slot, text]) => {
    expect(textWidthPx(text.content), text.content).toBeLessThanOrEqual(slotSpan(slot).width - 4);
  });
}

describe("the texts of the band in both languages", () => {
  for (const locale of MONITOR_C3_LANGUAGES) {
    it(`C3-L12-054 keeps the centre text of every state between the side texts and every softkey label inside its slot in ${locale}`, () => {
      const screen = ecg12Screen(ECG12_PATIENT, { locale });
      openEcg12(screen);
      expectTextsFit(screen);
      advanceScreen(screen, 10_000);
      expectTextsFit(screen);
      click(screen.harness, "soft5");
      screen.refresh();
      expectTextsFit(screen);
    });

    it(`C3-L12-054 keeps the measured state inside the slots in ${locale}`, () => {
      const screen = ecg12Screen(ECG12_PATIENT, { locale });
      measuredEcg12(screen);
      expectTextsFit(screen);
    });
  }
});

describe("the message line over the band", () => {
  it("C3-L12-049 C3-L12-050 shows Power off? over band line 1 with OK and Cancel in place of the labels, and gives band line 1 back unchanged", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    advanceScreen(screen, 3000);
    const before = line1(screen);
    click(screen.harness, "on");
    screen.refresh();
    const line = screen.byId("message-line");
    expect(line.getAttribute("data-style")).toBe("question");
    expect(rectsOfLine(line)).toEqual([
      { x: 0, y: 406, width: 640, height: 1, fill: DARK.separator },
      { x: 0, y: 407, width: 640, height: 48, fill: DARK.messageQuestionFill },
    ]);
    expect(textOf(line, "Power off?")).toMatchObject({ x: 320, fill: DARK.messageQuestionText });
    expect(labels(screen).map(([slot, text]) => [slot, text.content])).toEqual([
      [4, "OK"],
      [7, "Cancel"],
    ]);
    click(screen.harness, "soft7");
    screen.refresh();
    expect(screen.view.container.querySelector('[data-testid="message-line"]')).toBeNull();
    expect(line1(screen)).toEqual(before);
    expect(labels(screen).map(([slot]) => slot)).toEqual([1, 2, 5, 6, 7]);
  });

  it("C3-L12-050 shows the power-down count over band line 1 while the 12-lead ECG goes on", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    for (const slot of [1, 2, 3] as const) {
      send(screen.harness, { type: "server.setBattery", slot, levelPercent: 0 });
    }
    screen.refresh();
    expect(textsIn(screen.byId("message-line")).map((text) => text.content)).toEqual([
      "System Power-down in 10 sec",
    ]);
    expect(labels(screen).map(([slot]) => slot)).toEqual([1, 2, 5, 6, 7]);
  });

  it("C3-L12-050 C3-L12-054 shows the Not Implemented notice over band line 1 after Config., as an information line, and the band returns unchanged", () => {
    const screen = ecg12Screen();
    measuredEcg12(screen);
    const before = line1(screen);
    click(screen.harness, "soft1");
    screen.refresh();
    const line = screen.byId("message-line");
    expect(line.getAttribute("data-style")).toBe("information");
    expect(textOf(line, "Not Implemented").fill).toBe(DARK.messageInfoText);
    expect(labels(screen)).toHaveLength(6);
    advanceScreen(screen, 3500);
    expect(screen.view.container.querySelector('[data-testid="message-line"]')).toBeNull();
    expect(line1(screen)).toEqual(before);
  });

  it("C3-L12-048 shows the Not Implemented notice over band line 1 after a held Home", () => {
    const screen = ecg12Screen();
    analysingEcg12(screen);
    hold(screen.harness, "home", 3000);
    screen.refresh();
    expect(textsIn(screen.byId("message-line")).map((text) => text.content)).toEqual([
      "Not Implemented",
    ]);
  });
});

function rectsOfLine(line: Element): readonly ReturnType<typeof rectView>[] {
  return [...line.querySelectorAll("rect")].map(rectView);
}
