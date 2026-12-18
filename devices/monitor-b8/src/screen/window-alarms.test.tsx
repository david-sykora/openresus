import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { NO_WINDOW_ALARMS } from "../alarm/alarm-window-signals.js";
import { NO_NIBP_WINDOW_VIEW } from "../nibp/nibp-view.js";
import { ParameterWindow } from "./ParameterWindow.js";
import { SCREEN_THEME } from "./theme.js";
import { lineLayoutOf } from "./window-lines.js";
import { windowsOf } from "./windows.js";

import type { WindowAlarms } from "../alarm/alarm-window-signals.js";
import type { WindowView } from "./windows.js";

afterEach(cleanup);

const i18n = createTranslator({ locale: "en", catalogues });

/** The windows of the factory page with alarm boxes. */
function windows(
  alarms: Partial<WindowAlarms>,
  settings: MonitorB8SetupProfile = monitorB8FactoryProfile,
): readonly WindowView[] {
  return windowsOf(settings, i18n, undefined, NO_NIBP_WINDOW_VIEW, {
    ...NO_WINDOW_ALARMS,
    ...alarms,
  });
}

function viewOf(
  id: string,
  alarms: Partial<WindowAlarms>,
  settings: MonitorB8SetupProfile = monitorB8FactoryProfile,
): WindowView {
  const found = windows(alarms, settings).find((view) => view.id === id);
  if (found === undefined) {
    throw new Error(`No window ${id}`);
  }
  return found;
}

function render1(view: WindowView): HTMLElement {
  return render(() => (
    <svg>
      <ParameterWindow view={view} focused={false} i18n={i18n} />
    </svg>
  )).container;
}

function part(root: Element, id: string): Element {
  const found = root.querySelector(`[data-testid='${id}']`);
  if (found === null) {
    throw new Error(`No ${id}`);
  }
  return found;
}

function attribute(element: Element, name: string): number {
  return Number(element.getAttribute(name));
}

describe("MonitorB8 parameter windows: alarm boxes on the numerics", () => {
  it.each([
    ["hr", "hr", "window-value"],
    ["spo2", "spo2", "window-value"],
    ["co2", "etco2", "window-value"],
    ["temp", "t1", "window-value"],
  ] as const)(
    "B8-ALM-093 B8-ALM-090 B8-SCR-045 the %s window draws the box of its alarm around the main numeric",
    (window, target, id) => {
      const root = render1(viewOf(window, { [target]: "high" }));
      expect(part(root, `${id}-alarm-fill`).getAttribute("fill")).toBe(SCREEN_THEME.alarmHighFill);
      expect(part(root, id).getAttribute("fill")).toBe(SCREEN_THEME.alarmWindowText);
    },
  );

  it("B8-SCR-045 B8-ALM-090 in the off phase the window has the normal look: no box, the parameter colour", () => {
    for (const id of ["hr", "spo2", "co2", "temp", "nibp"]) {
      const root = render1(viewOf(id, {}));
      expect(root.querySelector("[data-testid$='-alarm-fill']")).toBeNull();
    }
    expect(part(render1(viewOf("hr", {})), "window-value").getAttribute("fill")).toBe(
      SCREEN_THEME.ecg,
    );
  });

  it("B8-SCR-045 B8-ALM-093 OQ-1471 the PR alarm boxes the whole three-part line of the SpO2 window with 4 px padding and the main SpO2 value is unchanged", () => {
    const root = render1(viewOf("spo2", { pr: "medium" }));
    const text = part(root, "window-pulse-rate");
    const fill = part(root, "window-pulse-rate-alarm-fill");
    const layout = lineLayoutOf({ prefix: "PR", value: "---", unit: "/min" }, "centre", 158.5);
    expect(fill.getAttribute("fill")).toBe(SCREEN_THEME.alarmMediumFill);
    expect(text.getAttribute("fill")).toBe(SCREEN_THEME.alarmWindowText);
    // The box starts 4 px before the prefix and ends 4 px after the unit.
    expect(attribute(fill, "x")).toBeCloseTo(layout.left - 4, 6);
    expect(attribute(fill, "width")).toBeCloseTo(layout.width + 8, 6);
    // The digits of 22 px stand on the baseline 198 (14 px above the bottom): the box is 30 px high.
    expect(attribute(fill, "y")).toBe(198 - 22 - 4);
    expect(attribute(fill, "height")).toBe(22 + 8);
    expect(text.textContent).toBe("PR --- /min");
    expect(root.querySelector("[data-testid='window-value-alarm-fill']")).toBeNull();
  });

  it("B8-ALM-090 B8-ALM-093 B8-SCR-045 OQ-1471 the RR alarm boxes the RR line of the CO2 window, and the EtCO2 numeric is a box of its own", () => {
    const root = render1(viewOf("co2", { rr: "low", etco2: "high" }));
    expect(part(root, "window-rr-alarm-fill").getAttribute("fill")).toBe(SCREEN_THEME.alarmLowFill);
    expect(part(root, "window-value-alarm-fill").getAttribute("fill")).toBe(
      SCREEN_THEME.alarmHighFill,
    );
    expect(root.querySelector("[data-testid='window-fi-alarm-fill']")).toBeNull();
    // The box encloses the three parts of the line with 4 px padding, on the baseline 199.
    const layout = lineLayoutOf({ prefix: "RR", value: "---", unit: "/min" }, "centre", 158.5);
    const fill = part(root, "window-rr-alarm-fill");
    expect(attribute(fill, "x")).toBeCloseTo(layout.left - 4, 6);
    expect(attribute(fill, "width")).toBeCloseTo(layout.width + 8, 6);
    expect(attribute(fill, "y")).toBe(199 - 22 - 4);
  });

  it.each([
    ["sysDiaMean", "nibpSysDia", "window-nibp-primary", "---/---"],
    ["sysDiaMean", "nibpMean", "window-nibp-secondary", "(---)"],
    ["meanSysDia", "nibpSysDia", "window-nibp-secondary", "---/---"],
    ["meanSysDia", "nibpMean", "window-nibp-primary", "(---)"],
  ] as const)(
    "B8-ALM-090 B8-ALM-093 B8-SCR-045 OQ-1255 OQ-1471 with the display format %s an alarm of %s boxes the line %s (%s) and no other line",
    (displayFormat, target, line, text) => {
      const root = render1(
        viewOf(
          "nibp",
          { [target]: "medium" },
          {
            ...monitorB8FactoryProfile,
            nibp: { ...monitorB8FactoryProfile.nibp, displayFormat },
          },
        ),
      );
      const boxes = [...root.querySelectorAll("[data-testid$='-alarm-fill']")];
      expect(boxes.map((box) => box.getAttribute("data-testid"))).toEqual([`${line}-alarm-fill`]);
      expect(part(root, `${line}-alarm-fill`).getAttribute("fill")).toBe(
        SCREEN_THEME.alarmMediumFill,
      );
      expect(part(root, line).textContent).toBe(text);
      expect(part(root, line).getAttribute("fill")).toBe(SCREEN_THEME.alarmWindowText);
    },
  );

  it("B8-ALM-095 B8-ALM-096 B8-SCR-045 technical alarms give no box, and the limits of a window in alarm are as they were", () => {
    const normal = windows({});
    expect(normal.every((view) => view.alarm === undefined && view.lineAlarm === undefined)).toBe(
      true,
    );
    const inAlarm = viewOf("hr", { hr: "high" });
    expect(inAlarm.limits).toEqual(viewOf("hr", {}).limits);
    expect(inAlarm.alarmOff).toBe(false);
  });
});
