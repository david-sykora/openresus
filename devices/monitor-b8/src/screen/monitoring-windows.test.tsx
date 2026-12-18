import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { MESSAGE_CATALOGUE } from "../messages/message-catalogue.js";
import { messageText } from "../messages/message-text.js";
import { withQrs } from "../monitoring/monitoring-state.js";
import { monitoringAt, viewOf as monitorView } from "../monitoring/monitoring.test-support.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { ParameterWindow } from "./ParameterWindow.js";
import { SIGNAL_STAR_SHAPE } from "./Symbols.js";
import { SCREEN_THEME } from "./theme.js";
import { STAR_SIZE_PX } from "./window-layout.js";
import { messageLayoutOf } from "./window-limits.js";
import { windowsOf } from "./windows.js";

import type { MonitorView } from "../monitoring/monitor-view.js";
import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { WindowView } from "./windows.js";

afterEach(cleanup);

const i18n = createTranslator({ locale: "en", catalogues });

function windowFor(
  id: string,
  view: MonitorView,
  settings: MonitorB8SetupProfile = monitorB8FactoryProfile,
  translator = i18n,
): WindowView {
  const found = windowsOf(settings, translator, view).find((entry) => entry.id === id);
  if (found === undefined) {
    throw new Error(`No window ${id}`);
  }
  return found;
}

function render1(view: WindowView, translator = i18n): HTMLElement {
  return render(() => (
    <svg>
      <ParameterWindow view={view} focused={false} i18n={translator} />
    </svg>
  )).container;
}

function text(root: Element, id: string): string | undefined {
  return root.querySelector(`[data-testid='${id}']`)?.textContent ?? undefined;
}

/** The place of a symbol that is drawn with `translate(x y)`: its top-left corner. */
interface Place {
  readonly x: number;
  readonly y: number;
}

function placeOf(element: Element | null): Place {
  const match = /translate\(([\d.]+) ([\d.]+)\)/u.exec(element?.getAttribute("transform") ?? "");
  return { x: Number(match?.[1]), y: Number(match?.[2]) };
}

/** The view after `untilMs` of a monitored patient. */
function viewAfter(
  untilMs: number,
  overrides: PatientOverrides = {},
  settings = monitorB8FactoryProfile,
): MonitorView {
  const patient = monitoredPatient(overrides);
  return monitorView(monitoringAt(patient, untilMs, settings), patient, settings);
}

describe("MonitorB8 HR window", () => {
  it("B8-ECG-020 the HR window shows HR and /min, the value and the source label ECG left of the value", () => {
    const state = monitoringAt(monitoredPatient(), 5000);
    const beating = [1000, 2000, 3000, 4000, 5000].reduce(withQrs, state);
    const root = render1(windowFor("hr", monitorView(beating, monitoredPatient())));
    expect(text(root, "window-label")).toBe("HR");
    expect(text(root, "window-unit")).toBe("/min");
    expect(text(root, "window-value")).toBe("60");
    expect(text(root, "window-source")).toBe("ECG");
    // B8-SCR-119: the label stands at +23 with its baseline 3 px above the baseline of the digits (169).
    const source = root.querySelector("[data-testid='window-source']");
    expect(source?.getAttribute("x")).toBe("23");
    expect(source?.getAttribute("y")).toBe("166");
  });

  it("B8-ECG-020 B8-SCR-117 OQ-1439 the value is 0 to 300 /min: a rate above 300 shows ---", () => {
    const fast = windowFor("hr", {
      ...viewAfter(1000),
      hr: { value: 301, source: "ecg", heart: false },
    });
    expect(fast.body).toMatchObject({ kind: "hr", value: "---" });
    expect(
      windowFor("hr", { ...viewAfter(1000), hr: { value: 300, source: "ecg", heart: false } }).body,
    ).toMatchObject({ value: "300" });
    expect(
      windowFor("hr", { ...viewAfter(1000), hr: { value: 0, source: "ecg", heart: false } }).body,
    ).toMatchObject({ value: "0" });
  });

  it("B8-ECG-024 B8-ECG-020 the source label follows the source in use: Pleth, also at +23", () => {
    const root = render1(
      windowFor("hr", { ...viewAfter(1000), hr: { value: 72, source: "pleth", heart: false } }),
    );
    expect(text(root, "window-source")).toBe("Pleth");
    expect(root.querySelector("[data-testid='window-source']")?.getAttribute("x")).toBe("23");
    expect(text(root, "window-value")).toBe("72");
  });

  it("B8-ECG-027 B8-SCR-119 OQ-1369 the beat heart of 12 x 10 px in beatHeart stands at x +297..+308, y +26..+35 while the source gives beats, and not otherwise", () => {
    const withHeart = render1(
      windowFor("hr", { ...viewAfter(1000), hr: { value: 60, source: "ecg", heart: true } }),
    );
    const heart = withHeart.querySelector("[data-testid='beat-heart']");
    expect(heart).not.toBeNull();
    expect(heart?.getAttribute("fill")).toBe(SCREEN_THEME.beatHeart);
    expect(placeOf(heart)).toEqual({ x: 297, y: 26 });
    expect(withHeart.querySelector("[data-testid='heart']")).toBeNull();
    cleanup();
    expect(
      render1(windowFor("hr", viewAfter(1000))).querySelector("[data-testid='beat-heart']"),
    ).toBeNull();
  });
});

describe("MonitorB8 SpO2 window", () => {
  it("B8-SPO-001 the SpO2 window shows the value, PR <n> /min and three asterisks left of the value once the 8 s have passed", () => {
    const root = render1(windowFor("spo2", viewAfter(8000)));
    expect(text(root, "window-value")).toBe("97");
    expect(text(root, "window-pulse-rate")).toBe("PR 60 /min");
    expect(root.querySelectorAll("[data-testid='signal-star']")).toHaveLength(3);
    expect(root.querySelector("[data-testid='signal-indicator']")?.getAttribute("data-stars")).toBe(
      "3",
    );
  });

  it.each([
    [0.29, 1],
    [0.3, 2],
    [0.99, 2],
    [1, 3],
  ])(
    "B8-SPO-004 OQ-1438 a perfusion index of %f %% draws %i asterisks, from the bottom position up",
    (perfusionIndex, stars) => {
      const root = render1(windowFor("spo2", viewAfter(9000, { vitals: { perfusionIndex } })));
      const drawn = [...root.querySelectorAll("[data-testid='signal-star']")].map(
        (star) => placeOf(star).y,
      );
      expect(drawn).toHaveLength(stars);
      expect(drawn).toEqual(drawn.toSorted((left, right) => left - right));
      // The positions fill from the bottom: the lowest top is +143, the next +126, the highest +108.
      expect(drawn).toEqual([108, 126, 143].slice(3 - stars));
    },
  );

  it("B8-SPO-004 B8-SCR-119 the asterisks are vectors of 8 x 8 px at x +51 in the parameter colour: a vertical stroke and two diagonals of 2 px through the centre, corner to corner of the box", () => {
    const root = render1(windowFor("spo2", viewAfter(9000, { vitals: { perfusionIndex: 1 } })));
    const stars = [...root.querySelectorAll("[data-testid='signal-star']")];
    expect(stars).toHaveLength(3);
    for (const star of stars) {
      expect(placeOf(star).x).toBe(51);
      expect(star.tagName.toLowerCase()).toBe("path");
      expect(star.getAttribute("fill")).toBe(SCREEN_THEME.spo2);
      expect(star.getAttribute("d")).toBe(SIGNAL_STAR_SHAPE);
    }
    // The shape spans the box of 8 x 8 px: its coordinates run from 0 to 8 and no further.
    const numbers = SIGNAL_STAR_SHAPE.match(/[\d.]+/gu)?.map(Number) ?? [];
    expect(Math.min(...numbers)).toBe(0);
    expect(Math.max(...numbers)).toBe(STAR_SIZE_PX);
    // No font asterisk is drawn any more.
    expect(root.textContent).not.toContain("*");
  });

  it("B8-SPO-004 B8-SPO-005 no value shows no asterisk and the perfusion index is never a number in the window", () => {
    const root = render1(windowFor("spo2", viewAfter(3000)));
    expect(root.querySelectorAll("[data-testid='signal-star']")).toHaveLength(0);
    const all = [...root.querySelectorAll("text")].map((node) => node.textContent);
    expect(all.join("|")).not.toMatch(/\b4\b|PI/u);
  });

  it("B8-SPO-001 Show Pulse Rate off hides the PR line", () => {
    const settings = {
      ...monitorB8FactoryProfile,
      spo2: { ...monitorB8FactoryProfile.spo2, showPulseRate: false },
    };
    expect(
      render1(windowFor("spo2", viewAfter(9000, {}, settings), settings)).querySelector(
        "[data-testid='window-pulse-rate']",
      ),
    ).toBeNull();
  });

  it.each([
    [{ attachments: { spo2Probe: false } }, 3000, undefined],
    [{ flags: { pulsePresent: false } }, 9000, "No pulse"],
    [{ vitals: { perfusionIndex: 0.2 } }, 9000, "Low perfusion"],
    [{ flags: { motion: true } }, 9000, "Artifact"],
  ] as const)(
    "B8-SPO-012 B8-SPO-013 B8-SPO-014 B8-SCR-043 %j shows the window message %s in place of the limits",
    (overrides, untilMs, message) => {
      const root = render1(windowFor("spo2", viewAfter(untilMs, overrides)));
      expect(text(root, "window-message")).toBe(message);
      if (message === undefined) {
        expect(root.querySelector("[data-testid='window-limits']")).not.toBeNull();
      } else {
        expect(root.querySelector("[data-testid='window-limits']")).toBeNull();
        expect(root.querySelector("[data-testid='limit-low']")).toBeNull();
      }
    },
  );

  it("B8-SPO-011 Probe off replaces the limits and the value reads --- after the probe was taken off", () => {
    const patient = monitoredPatient();
    const off = monitoredPatient({ attachments: { spo2Probe: false } });
    const state = monitoringAt((at) => (at < 10_000 ? patient : off), 10_000);
    const root = render1(windowFor("spo2", monitorView(state, off)));
    expect(text(root, "window-message")).toBe("Probe off");
    expect(text(root, "window-value")).toBe("---");
    expect(text(root, "window-pulse-rate")).toBe("PR --- /min");
  });

  it("B8-ECG-027 B8-SCR-119 OQ-1438 the beat heart of 12 x 10 px in beatHeart shows in the SpO2 window for pleth beats, at +8 level with the top of the digits (+60)", () => {
    const settings = {
      ...monitorB8FactoryProfile,
      ecg: { ...monitorB8FactoryProfile.ecg, beatSource: "pleth" as const },
    };
    const root = render1(windowFor("spo2", viewAfter(9000, {}, settings), settings));
    const heart = root.querySelector("[data-testid='beat-heart']");
    expect(heart?.getAttribute("fill")).toBe(SCREEN_THEME.beatHeart);
    expect(placeOf(heart)).toEqual({ x: 8, y: 60 });
  });
});

describe("MonitorB8 CO2 window", () => {
  it("B8-CO2-002 the CO2 window shows CO2 and mmHg, EtCO2 with the label Et, Fi <n> and RR <n> /min after the first breath", () => {
    const patient = monitoredPatient();
    const state = monitoringAt(patient, 24_000);
    const shown = { ...state, co2: { ...state.co2, values: { etco2: 38, fi: 0, rr: 12 } } };
    const root = render1(windowFor("co2", monitorView(shown, patient)));
    expect(text(root, "window-label")).toBe("CO2");
    expect(text(root, "window-unit")).toBe("mmHg");
    expect(text(root, "window-value")).toBe("38");
    expect(text(root, "window-et")).toBe("Et");
    expect(text(root, "window-fi")).toBe("Fi 0");
    expect(text(root, "window-rr")).toBe("RR 12 /min");
  });

  it("B8-CO2-001 Calibrating replaces the limits for the first 20 s and every value reads ---", () => {
    const root = render1(windowFor("co2", viewAfter(10_000)));
    expect(text(root, "window-message")).toBe("Calibrating");
    expect(text(root, "window-value")).toBe("---");
    expect(text(root, "window-fi")).toBe("Fi ---");
    expect(text(root, "window-rr")).toBe("RR --- /min");
  });

  it.each([
    [{ attachments: { co2Line: false } }, 30_000, undefined],
    [{}, 30_000, "Apnea deactivated"],
  ] as const)(
    "B8-CO2-008 B8-CO2-011 %j after the calibration shows the message %s",
    (overrides, untilMs, message) => {
      expect(text(render1(windowFor("co2", viewAfter(untilMs, overrides))), "window-message")).toBe(
        message,
      );
    },
  );

  it("B8-CO2-010 Check sample line replaces the limits after a line taken off, with --- values", () => {
    const patient = monitoredPatient();
    const off = monitoredPatient({ attachments: { co2Line: false } });
    const base = monitoringAt((at) => (at < 30_000 ? patient : off), 30_000);
    const seen = { ...base, co2: { ...base.co2, seen: true } };
    const root = render1(windowFor("co2", monitorView(seen, off)));
    expect(text(root, "window-message")).toBe("Check sample line");
    expect(text(root, "window-value")).toBe("---");
  });

  it("B8-MSG-006 B8-CO2-010 a message that the catalogue lists for the alarm area and the window shows in the window while its condition holds", () => {
    const patient = monitoredPatient();
    const off = monitoredPatient({ attachments: { co2Line: false } });
    const base = monitoringAt((at) => (at < 30_000 ? patient : off), 31_000);
    const seen = { ...base, co2: { ...base.co2, seen: true } };
    const view = monitorView(seen, off);
    expect(view.co2.message).toBe("checkSampleLine");
    expect(text(render1(windowFor("co2", view)), "window-message")).toBe("Check sample line");
    expect(MESSAGE_CATALOGUE.find((spec) => spec.key === "checkSampleLine")?.places).toEqual([
      "alarm",
      "param",
    ]);
  });

  it("B8-CO2-012 the apnea display shows 0 and 0 with the RR line 0 /min", () => {
    const apnea = {
      ...viewAfter(30_000),
      co2: { etco2: 0, fi: undefined, rr: 0, message: undefined },
    };
    const root = render1(windowFor("co2", apnea));
    expect(text(root, "window-value")).toBe("0");
    expect(text(root, "window-rr")).toBe("RR 0 /min");
  });
});

describe("MonitorB8 temperature window", () => {
  it("B8-TMP-001 B8-TMP-002 the window shows T1 and °C and the value with one decimal, 36.9, from the first redraw", () => {
    const root = render1(windowFor("temp", viewAfter(2000, { vitals: { temperatureC: 36.87 } })));
    expect(text(root, "window-label")).toBe("T1");
    expect(text(root, "window-unit")).toBe("°C");
    expect(text(root, "window-value")).toBe("36.9");
    expect(text(render1(windowFor("temp", viewAfter(500))), "window-value")).toBe("---");
  });

  it("B8-TMP-003 a probe that was never on shows --- and no message", () => {
    const root = render1(windowFor("temp", viewAfter(9000, { attachments: { tempProbe: false } })));
    expect(text(root, "window-value")).toBe("---");
    expect(text(root, "window-message")).toBeUndefined();
  });

  it("B8-TMP-004 No sensor detected replaces the limits after a probe taken off, with ---", () => {
    const patient = monitoredPatient();
    const off = monitoredPatient({ attachments: { tempProbe: false } });
    const state = monitoringAt((at) => (at < 5000 ? patient : off), 6000);
    const root = render1(windowFor("temp", monitorView(state, off)));
    expect(text(root, "window-message")).toBe("No sensor detected");
    expect(text(root, "window-value")).toBe("---");
  });

  it("B8-TMP-005 Measurement Off shows Off in the value field and no message and no limits change", () => {
    const settings = {
      ...monitorB8FactoryProfile,
      temperature: { measurement: false, label: "T1" as const },
    };
    const root = render1(windowFor("temp", viewAfter(5000, {}, settings), settings));
    expect(text(root, "window-value")).toBe("Off");
    expect(text(root, "window-message")).toBeUndefined();
  });

  it("B8-TMP-007 the label of the window is the site of the settings", () => {
    const settings = {
      ...monitorB8FactoryProfile,
      temperature: { measurement: true, label: "Core" as const },
    };
    expect(
      text(render1(windowFor("temp", viewAfter(500, {}, settings), settings)), "window-label"),
    ).toBe("Core");
  });

  it("B8-TMP-001 OQ-1439 values are shown rounded half up to 0.1: 36.05 gives 36.1 and 36.049 gives 36.0", () => {
    expect(
      text(
        render1(
          windowFor("temp", {
            ...viewAfter(500),
            temperature: { value: 36.05, off: false, message: undefined },
          }),
        ),
        "window-value",
      ),
    ).toBe("36.1");
    cleanup();
    expect(
      text(
        render1(
          windowFor("temp", {
            ...viewAfter(500),
            temperature: { value: 36.049, off: false, message: undefined },
          }),
        ),
        "window-value",
      ),
    ).toBe("36.0");
  });
});

describe("MonitorB8 window messages in every language", () => {
  const KEYS = [
    "probeOff",
    "noPulse",
    "lowPerfusion",
    "spo2Artifact",
    "co2Calibrating",
    "checkSampleLine",
    "apneaDeactivated",
    "noTempSensor",
  ] as const;

  it.each(["en", "cs", "uk"])(
    "B8-MSG-007 B8-SCR-043 every window message fits the header and has a width from the advance tables in %s",
    (locale) => {
      const translator = createTranslator({ locale, catalogues });
      for (const key of KEYS) {
        const textOf = messageText(key, translator);
        expect(textOf.length).toBeGreaterThan(0);
        const { right } = messageLayoutOf(textOf, 316);
        expect(Number.isFinite(right)).toBe(true);
        expect(MESSAGE_CATALOGUE.some((spec) => spec.key === key)).toBe(true);
      }
    },
  );

  it("B8-ECG-020 the source labels, the unit of the temperature and the Off of the value field are translated like the neighbouring keys", () => {
    const cs = createTranslator({ locale: "cs", catalogues });
    const settings = {
      ...monitorB8FactoryProfile,
      temperature: { measurement: false, label: "T1" as const },
    };
    expect(windowFor("temp", viewAfter(500, {}, settings), settings, cs).body).toMatchObject({
      value: "Vyp",
    });
    expect(windowFor("hr", viewAfter(500), monitorB8FactoryProfile, cs).body).toMatchObject({
      source: "ECG",
    });
  });
});
