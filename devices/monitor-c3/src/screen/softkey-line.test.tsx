import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { MonitorC3Mode } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { click, powerOn, profileWith } from "../machine/harness.test-support.js";
import { applyMode } from "../machine/metronome-rig.test-support.js";
import { DEVICE_AREA_HOOKS, monitoringSoftkeys } from "../menus/device-hooks.js";
import { BLANK_LABEL } from "../menus/softkey-label.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { SOFTKEY_SLOTS, slotCentre, slotSpan } from "./geometry.js";
import { PACER_THEME } from "./pacer-theme.js";
import { renderScreen } from "./screen.test-support.js";
import { SoftkeyLine } from "./SoftkeyLine.js";
import { SPEAKER_SIZE } from "./symbols/SpeakerSymbol.js";
import { textWidthPx } from "./text-metrics.js";
import { NIBP_THEME, SCREEN_THEME } from "./theme.js";

import type { SoftkeyLabel } from "../menus/softkey-label.js";
import type { ScreenFixture } from "./screen.test-support.js";
import type { PaletteName } from "./theme.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const i18n = createTranslator({ locale: "en", catalogues });

/** The softkey line of the monitoring mode at a switch-on: the QRS/pulse tone is off (C3-ECG-025). */
const MONITORING_SOFTKEYS = monitoringSoftkeys("off", true);

function line(
  labels: readonly SoftkeyLabel[],
  mode: MonitorC3Mode = "monitoring",
  palette: PaletteName = "inverted",
): ReturnType<typeof render> {
  return render(() => (
    <svg>
      <SoftkeyLine labels={labels} mode={mode} palette={palette} i18n={i18n} />
    </svg>
  ));
}

function home(
  key: "on" | "aed" | "manual" = "on",
  options: Parameters<typeof renderScreen>[0] = {},
): ScreenFixture {
  const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS, ...options });
  powerOn(screen.harness, key);
  return screen;
}

function labelsOf(screen: ScreenFixture): readonly string[] {
  return [...screen.byId("softkey-line").querySelectorAll("text")].map((text) => text.textContent);
}

describe("softkey slots", () => {
  it("C3-SCR-040 draws the line at y 456..479 with the current function of each of the seven softkeys", () => {
    const screen = home();
    const fill = screen.byId("softkey-line").querySelector("rect");
    expect([
      fill?.getAttribute("y"),
      fill?.getAttribute("height"),
      fill?.getAttribute("width"),
    ]).toEqual(["456", "24", "640"]);
    expect(labelsOf(screen)).toEqual(["QRS/PT", "Views", "Trend", "LT-ECG", "D-ECG", "NIBP"]);
  });

  it("C3-SCR-044 C3-CPR-023 draws Metr. off in slot 7 of the monitoring line while the metronome runs, centred in the slot, and the empty slot 7 otherwise", () => {
    const empty = line(monitoringSoftkeys("off", true));
    expect([...empty.container.querySelectorAll("text")]).toHaveLength(6);
    const running = line(monitoringSoftkeys("off", true, true));
    const texts = [...running.container.querySelectorAll("text")];
    expect(texts.map((text) => text.textContent)).toEqual([
      "QRS/PT",
      "Views",
      "Trend",
      "LT-ECG",
      "D-ECG",
      "NIBP",
      "Metr. off",
    ]);
    const last = texts.at(-1);
    expect(last?.getAttribute("text-anchor")).toBe("middle");
    expect(Math.round(Number(last?.getAttribute("x")) * 10) / 10).toBe(594.3);
  });

  it("C3-SCR-044 C3-CPR-023 draws Metr. off after the metronome was started in manual mode and switched to monitoring mode", () => {
    const screen = home("manual");
    applyMode(screen.harness, "adult30to2");
    click(screen.harness, "monitor");
    screen.refresh();
    expect(labelsOf(screen).at(-1)).toBe("Metr. off");
    click(screen.harness, "soft7");
    screen.refresh();
    expect(labelsOf(screen)).toEqual(["QRS/PT", "Views", "Trend", "LT-ECG", "D-ECG", "NIBP"]);
  });

  it("C3-SCR-041 divides the line into seven equal slots of 640 / 7 px and centres each label in its slot", () => {
    expect(SOFTKEY_SLOTS.map((slot) => slotSpan(slot).x)).toEqual([0, 91, 183, 274, 366, 457, 549]);
    expect(SOFTKEY_SLOTS.map((slot) => slotSpan(slot).x + slotSpan(slot).width - 1)).toEqual([
      90, 182, 273, 365, 456, 548, 639,
    ]);
    expect(SOFTKEY_SLOTS.map((slot) => Math.round(slotCentre(slot) * 10) / 10)).toEqual([
      45.7, 137.1, 228.6, 320, 411.4, 502.9, 594.3,
    ]);
    const view = line(MONITORING_SOFTKEYS);
    const texts = [...view.container.querySelectorAll("text")];
    const xs = texts.map((text) => Number(text.getAttribute("x")));
    expect(xs.slice(1).map((x) => Math.round(x * 10) / 10)).toEqual([
      137.1, 228.6, 320, 411.4, 502.9,
    ]);
    // `QRS/PT` and its speaker symbol stand as one group centred in slot 1 (C3-ECG-023).
    const group = textWidthPx("QRS/PT") + 4 + SPEAKER_SIZE.width;
    expect(Math.round(((xs[0] ?? 0) + group / 2) * 10) / 10).toBe(45.7);
    expect(texts.slice(1).every((t) => t.getAttribute("text-anchor") === "middle")).toBe(true);
  });

  it("C3-SCR-042 draws the labels regular, capitals at y 462..472, without separators between the slots", () => {
    const view = line(MONITORING_SOFTKEYS);
    const text = view.container.querySelector("text");
    expect([text?.getAttribute("y"), text?.getAttribute("font-size")]).toEqual(["473", "15"]);
    expect(view.container.querySelectorAll("rect")).toHaveLength(1);
    expect(view.container.querySelectorAll("line")).toHaveLength(0);
  });

  it("C3-SCR-042 draws a greyed label in softkeyTextGreyed in monitoring mode and an empty label not at all", () => {
    const labels: SoftkeyLabel[] = [
      { kind: "text", textKey: "device.monitorC3.softkey.qrsPt", greyed: true },
      BLANK_LABEL,
      { kind: "text", textKey: "device.monitorC3.softkey.views" },
    ];
    const view = line(labels);
    const texts = [...view.container.querySelectorAll("text")];
    expect(texts).toHaveLength(2);
    expect(texts[0]?.getAttribute("fill")).toBe(SCREEN_THEME.inverted.softkeyTextGreyed);
    expect(texts[1]?.getAttribute("fill")).toBe(SCREEN_THEME.inverted.softkeyText);
  });

  it("C3-NBP-011 OQ-767 draws Auto selected and greyed in the lockout with the box and the greyed text colour of the NIBP palette", () => {
    const labels: SoftkeyLabel[] = [
      { kind: "text", textKey: "device.monitorC3.softkey.auto", greyed: true, inverted: true },
    ];
    for (const palette of ["inverted", "default"] as const) {
      const view = render(() => (
        <svg>
          <SoftkeyLine labels={labels} mode="monitoring" palette={palette} i18n={i18n} nibpOpen />
        </svg>
      ));
      const box = view.container.querySelector("[data-testid='softkey-box']");
      expect(box?.getAttribute("fill")).toBe(entryOf(NIBP_THEME, palette).boxFill);
      expect(view.container.querySelector("text")?.getAttribute("fill")).toBe(
        entryOf(NIBP_THEME, palette).greyed,
      );
      cleanup();
    }
  });

  it("C3-SCR-043 C3-PAC-083 OQ-822 colours the line softkeyFill in monitoring mode, defibFill in AED and manual mode and pacerFill with the plain label colour of 09 in pacer mode", () => {
    for (const palette of ["inverted", "default"] as const) {
      const theme = entryOf(SCREEN_THEME, palette);
      const expected: readonly (readonly [MonitorC3Mode, string, string])[] = [
        ["monitoring", theme.softkeyFill, theme.softkeyText],
        ["aed", theme.defibFill, theme.defibText],
        ["manual", theme.defibFill, theme.defibText],
        ["pacer", theme.pacerFill, entryOf(PACER_THEME, palette).label],
      ];
      for (const [mode, fill, text] of expected) {
        const view = line(MONITORING_SOFTKEYS, mode, palette);
        expect(view.container.querySelector("rect")?.getAttribute("fill")).toBe(fill);
        expect(view.container.querySelector("text")?.getAttribute("fill")).toBe(text);
        cleanup();
      }
    }
  });

  it("C3-SCR-044 shows QRS/PT, Views, Trend, LT-ECG, D-ECG and NIBP in slots 1 to 6 and slot 7 empty in monitoring mode", () => {
    expect(MONITORING_SOFTKEYS).toHaveLength(7);
    expect(MONITORING_SOFTKEYS.map((label) => label.kind)).toEqual([
      "text",
      "text",
      "text",
      "text",
      "text",
      "text",
      "blank",
    ]);
    const czech = createTranslator({ locale: "cs", catalogues });
    const view = render(() => (
      <svg>
        <SoftkeyLine
          labels={MONITORING_SOFTKEYS}
          mode="monitoring"
          palette="inverted"
          i18n={czech}
        />
      </svg>
    ));
    expect([...view.container.querySelectorAll("text")].map((text) => text.textContent)).toEqual([
      "QRS/PT",
      "Pohledy",
      "Trend",
      "LT-EKG",
      "D-EKG",
      "NIBP",
    ]);
  });

  it("C3-SCR-045 never shows tab labels, Cancel in slot 5 or OK in slot 6 of a configuration dialogue: the dialogue is not reachable", () => {
    const screen = home();
    expect(labelsOf(screen)[4]).toBe("D-ECG");
    expect(labelsOf(screen)[5]).toBe("NIBP");
    click(screen.harness, "soft2");
    expect(labelsOf(screen)).toEqual(["QRS/PT", "Views", "Trend", "LT-ECG", "D-ECG", "NIBP"]);
  });
});

describe("softkey labels of the states", () => {
  it("C3-CTL-031 draws the labels of the power-off prompt, the code entry and the wrong-code prompt, and the arrows as shapes", () => {
    const screen = home("on", {
      setup: profileWith({ access: { manualDefibCodeRequired: true } }),
    });
    click(screen.harness, "manual");
    expect(labelsOf(screen)).toEqual(["0", "1", "2", "3", "4", "Cancel"]);
    expect(screen.byId("softkey-line").querySelector("[data-symbol='arrow-right']")).not.toBeNull();
    click(screen.harness, "soft6");
    expect(labelsOf(screen)).toEqual(["5", "6", "7", "8", "9", "Cancel"]);
    expect(screen.byId("softkey-line").querySelector("[data-symbol='arrow-left']")).not.toBeNull();
  });

  it("C3-CTL-031 draws the labels of the start mode from the draw stage softkeyLabels and the bare line before", () => {
    const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS });
    click(screen.harness, "on");
    screen.harness.clock.advanceBy(11_700);
    expect(screen.byId("softkey-line")).toBeTruthy();
    expect(labelsOf(screen)).toEqual([]);
    screen.harness.clock.advanceBy(1500);
    expect(labelsOf(screen)).toEqual(["QRS/PT", "Views", "Trend", "LT-ECG", "D-ECG", "NIBP"]);
  });
});
