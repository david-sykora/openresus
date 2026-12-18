import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import { click, profileWith } from "../machine/harness.test-support.js";
import {
  NO_ECG_CABLE,
  PACER_PATIENT,
  PADS_OFF,
  changePatient,
  detents,
  giveHr,
  pulseTimes,
  send,
  stimNow,
} from "../machine/pacer-rig.test-support.js";
import { freshChannels } from "../monitoring/fixtures.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { sweepConfigOf } from "./curve-sweep.js";
import { curveViewsOf } from "./curve-view.js";
import { PX_PER_MM, fieldRect } from "./geometry.js";
import {
  advanceScreen,
  advanceToPulse,
  basicScreen,
  runningScreen,
} from "./pacer-screen-rig.test-support.js";
import { PacerSpikes } from "./PacerMarkers.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";
import type { PaletteName } from "./theme.js";

beforeEach(() => {
  installCanvasStub();
});

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const PALETTES: readonly PaletteName[] = ["inverted", "default"];

/** The sweep: 25 mm/s over a trace area of 608 px (C3-SCR-030). */
const PX_PER_MS = (25 * PX_PER_MM) / 1000;
const TRACE_LEFT = 31;
const TRACE_WIDTH = 608;

const CAPTURING: PatientOverrides = {
  ...PACER_PATIENT,
  flags: { pacingCaptured: true },
};

function attr(element: Element | null | undefined, name: string): string | null {
  return element?.getAttribute(name) ?? null;
}

function all(screen: MonitoredScreen, id: string): readonly Element[] {
  return [...screen.view.container.querySelectorAll(`[data-testid='${id}']`)];
}

/** The column of the trace where the moment `at` is written, from the numbers of the sweep (C3-SCR-030). */
function columnAt(screen: MonitoredScreen, at: number): number {
  const origin = screen.harness.actor.getSnapshot().context.monitoring.ecg.traceFrom.curve1;
  return Math.floor(TRACE_LEFT + (((at - origin) * PX_PER_MS) % TRACE_WIDTH));
}

/** A running pacer in DEMAND with the first pulse delivered and the screen read just after it. */
function afterFirstPulse(
  patient: PatientOverrides = PACER_PATIENT,
  palette: PaletteName = "inverted",
): MonitoredScreen {
  const screen = runningScreen(patient, { setup: profileWith({ display: { colours: palette } }) });
  advanceScreen(screen, 1800);
  return screen;
}

describe("spikes", () => {
  it("C3-PAC-045 draws a spike for each delivered pulse in curve field 1: 1 px wide, 46 px high from 30 px above to 15 px below the baseline, at the sweep position of the pulse time", () => {
    const screen = afterFirstPulse();
    advanceScreen(screen, 1000);
    const times = pulseTimes(screen.harness);
    expect(times).toHaveLength(2);
    const spikes = all(screen, "pacer-spike");
    expect(spikes).toHaveLength(2);
    const top = fieldRect("curve1").y + 47 - 30;
    expect(spikes.map((spike) => attr(spike, "x"))).toEqual(
      times.map((at) => String(columnAt(screen, at))),
    );
    for (const spike of spikes) {
      expect([attr(spike, "y"), attr(spike, "width"), attr(spike, "height")]).toEqual([
        String(top),
        "1",
        "46",
      ]);
    }
    expect(Number(attr(spikes[0], "y")) + Number(attr(spikes[0], "height")) - 1).toBe(
      fieldRect("curve1").y + 47 + 15,
    );
  });

  it("C3-PAC-045 draws the spike in the colour of 09 for each palette", () => {
    for (const palette of PALETTES) {
      const screen = afterFirstPulse(PACER_PATIENT, palette);
      expect(attr(all(screen, "pacer-spike")[0], "fill")).toBe(
        palette === "default" ? "#00A200" : "#A0C0A0",
      );
      cleanup();
    }
  });

  it("C3-PAC-045 draws a spike whether or not the pulse captures", () => {
    const plain = afterFirstPulse();
    const captured = afterFirstPulse(CAPTURING);
    expect(all(plain, "pacer-spike")).toHaveLength(1);
    expect(all(captured, "pacer-spike")).toHaveLength(1);
    const flags = captured.harness.actor
      .getSnapshot()
      .context.pacer.pulses.map((pulse) => pulse.captured);
    expect(flags).toEqual([true]);
    expect(
      plain.harness.actor.getSnapshot().context.pacer.pulses.map((pulse) => pulse.captured),
    ).toEqual([false]);
  });

  it("C3-PAC-045 OQ-745 gives the spike the same size at every ECG gain", () => {
    const views = curveViewsOf("pacer", freshChannels("pacer"));
    const first = views.at(0);
    if (first === undefined) {
      throw new Error("No curve");
    }
    const rects = ([1, 2] as const).map((gain) => {
      const view = { ...first, gain, originMs: 0 };
      const sweep = sweepConfigOf(view, fieldRect("curve1"), "inverted", () => undefined);
      const rendered = render(() => (
        <svg>
          <PacerSpikes
            rect={fieldRect("curve1")}
            palette="inverted"
            colour="#7BFF7B"
            pulseTimesMs={[1000]}
            sweep={sweep}
            nowMs={1500}
            lozenges
          />
        </svg>
      ));
      const spike = rendered.container.querySelector("[data-testid='pacer-spike']");
      const geometry = ["x", "y", "width", "height"].map((name) => attr(spike, name));
      cleanup();
      return geometry;
    });
    expect(rects[0]).toEqual(rects[1]);
  });

  it("C3-PAC-045 erases a spike with the trace on the next sweep: it is gone after 6.3 s while the later ones stay", () => {
    const screen = afterFirstPulse();
    const first = pulseTimes(screen.harness)[0] ?? 0;
    advanceScreen(screen, 6000);
    expect(
      all(screen, "pacer-spike").some((spike) => attr(spike, "data-at") === String(first)),
    ).toBe(true);
    advanceScreen(screen, 500);
    expect(
      all(screen, "pacer-spike").some((spike) => attr(spike, "data-at") === String(first)),
    ).toBe(false);
    expect(all(screen, "pacer-spike").length).toBeGreaterThan(3);
  });

  it("C3-PAC-045 draws no spike before the first pulse and none while the pacer is inactive", () => {
    const screen = runningScreen();
    advanceScreen(screen, 1000);
    expect(all(screen, "pacer-spike")).toHaveLength(0);
    expect(stimNow(screen.harness)).not.toBe("hidden");
  });

  it("C3-PAC-048 draws no spike and no small lozenge in a curve field that shows DEauto, however many pulses were delivered", () => {
    const screen = afterFirstPulse();
    expect(all(screen, "pacer-spike")).toHaveLength(1);
    changePatient(screen.harness, NO_ECG_CABLE);
    screen.refresh();
    expect(
      screen.view.container.querySelector("[data-testid='curve-labels'] text")?.textContent,
    ).toBe("DEauto");
    expect(all(screen, "pacer-spike")).toHaveLength(0);
    expect(all(screen, "pacer-lozenge-small")).toHaveLength(0);
  });

  it("C3-PAC-048 C3-PAC-008 never draws a spike for a pulse delivered while the field showed DEauto, also when IIauto comes back, and draws the spikes of the later pulses", () => {
    const screen = runningScreen(NO_ECG_CABLE);
    click(screen.harness, "soft3");
    advanceScreen(screen, 3000);
    const before = pulseTimes(screen.harness);
    expect(before.length).toBeGreaterThan(2);
    expect(all(screen, "pacer-spike")).toHaveLength(0);
    changePatient(screen.harness, PACER_PATIENT);
    advanceScreen(screen, 100);
    expect(
      screen.view.container.querySelector("[data-testid='curve-labels'] text")?.textContent,
    ).toBe("IIauto");
    expect(all(screen, "pacer-spike")).toHaveLength(0);
    advanceScreen(screen, 1000);
    const drawn = all(screen, "pacer-spike").map((spike) => Number(attr(spike, "data-at")));
    expect(drawn.length).toBeGreaterThan(0);
    expect(Math.min(...drawn)).toBeGreaterThan(Math.max(...before));
  });

  it("C3-PAC-048 draws no spike in FIX mode on the pads lead either", () => {
    const screen = runningScreen(NO_ECG_CABLE);
    click(screen.harness, "soft4");
    click(screen.harness, "soft3");
    advanceScreen(screen, 3000);
    expect(pulseTimes(screen.harness).length).toBeGreaterThan(2);
    expect(all(screen, "pacer-spike")).toHaveLength(0);
    expect(all(screen, "pacer-lozenge-small")).toHaveLength(0);
  });
});

describe("the small lozenge and the QRS marker", () => {
  it("C3-PAC-046 draws a filled lozenge of 5 px under each spike in the QRS marker row y +89..+93 of curve field 1, in the ECG colour, centred on the spike", () => {
    for (const palette of PALETTES) {
      const screen = afterFirstPulse(PACER_PATIENT, palette);
      const lozenge = all(screen, "pacer-lozenge-small")[0];
      const points = (attr(lozenge, "points") ?? "")
        .split(" ")
        .map((pair) => pair.split(",").map(Number));
      const xs = points.map(([x]) => x ?? 0);
      const ys = points.map(([, y]) => y ?? 0);
      const top = fieldRect("curve1").y + 89;
      expect([Math.min(...ys), Math.max(...ys)]).toEqual([top, top + 5]);
      expect(Math.max(...xs) - Math.min(...xs)).toBe(5);
      const spike = all(screen, "pacer-spike")[0];
      expect((Math.min(...xs) + Math.max(...xs)) / 2).toBe(Number(attr(spike, "x")) + 0.5);
      expect(attr(lozenge, "fill")).toBe(entryOf(SCREEN_THEME, palette).ecg);
      cleanup();
    }
  });

  it("C3-PAC-046 OQ-817 draws the small lozenge whatever ecg.qrsMarker says, and no QRS triangle while it is off", () => {
    const screen = runningScreen(PACER_PATIENT, {
      setup: profileWith({ ecg: { qrsMarker: false } }),
    });
    advanceScreen(screen, 1800);
    const [pulse] = pulseTimes(screen.harness);
    send(screen.harness, { type: "patient.qrs", at: (pulse ?? 0) + 85 });
    advanceScreen(screen, 200);
    expect(all(screen, "pacer-lozenge-small")).toHaveLength(1);
    expect(all(screen, "qrs-marker")).toHaveLength(0);
  });

  it("C3-PAC-046 follows the lozenge with the QRS triangle about 3 px to its right when the paced complex is sensed as QRS", () => {
    const screen = afterFirstPulse(CAPTURING);
    const [pulse] = pulseTimes(screen.harness);
    send(screen.harness, { type: "patient.qrs", at: (pulse ?? 0) + 85 });
    advanceScreen(screen, 200);
    const lozenge = all(screen, "pacer-lozenge-small")[0];
    const triangle = all(screen, "qrs-marker")[0];
    const xsOf = (element: Element | undefined): readonly number[] =>
      (attr(element, "points") ?? "").split(" ").map((pair) => Number(pair.split(",")[0]));
    const gap = Math.min(...xsOf(triangle)) - Math.max(...xsOf(lozenge));
    expect(gap).toBeGreaterThanOrEqual(2);
    expect(gap).toBeLessThanOrEqual(4);
  });

  it("C3-PAC-047 draws no sense marker of its own: a sensed intrinsic beat shows the QRS triangle and nothing of the pacer", () => {
    const screen = runningScreen();
    giveHr(screen.harness, 120);
    screen.refresh();
    expect(all(screen, "qrs-marker").length).toBeGreaterThan(0);
    expect(pulseTimes(screen.harness)).toHaveLength(0);
    expect(all(screen, "pacer-spike")).toHaveLength(0);
    expect(all(screen, "pacer-lozenge-small")).toHaveLength(0);
    expect(all(screen, "pacer-lozenge-large")).toHaveLength(0);
  });
});

describe("STIM and the large lozenge", () => {
  it("C3-PAC-041 C3-SCR-029 C3-MSG-020 OQ-821 draws STIM in bold at x 93 in the heart row of curve field 1, in the ECG colour of each palette", () => {
    for (const palette of PALETTES) {
      const screen = afterFirstPulse(PACER_PATIENT, palette);
      advanceScreen(screen, 0);
      const pulse = pulseTimes(screen.harness)[0] ?? 0;
      advanceScreen(screen, pulse + 250 - screen.harness.clock.now());
      const stim = screen.byId("pacer-stim").querySelector("text");
      expect(stim?.textContent).toBe("STIM");
      expect([attr(stim, "x"), attr(stim, "y"), attr(stim, "font-size")]).toEqual([
        "93",
        String(baselineOf(fieldRect("curve1").y + 9, "label")),
        "13",
      ]);
      expect(attr(stim, "fill")).toBe(entryOf(SCREEN_THEME, palette).ecg);
      expect(stim?.getAttribute("class")).toContain("bold");
      cleanup();
    }
  });

  it("C3-PAC-042 flashes STIM once per delivered pulse: off until 0.1 s after the pulse, on for 0.4 s, off again", () => {
    const screen = afterFirstPulse();
    const pulse = pulseTimes(screen.harness)[0] ?? 0;
    const stimAt = (ms: number): number => {
      advanceScreen(screen, pulse + ms - screen.harness.clock.now());
      return all(screen, "pacer-stim").length;
    };
    expect([stimAt(99), stimAt(100), stimAt(499), stimAt(500)]).toEqual([0, 1, 1, 0]);
  });

  it("C3-PAC-042 hides STIM at 0 mA", () => {
    const screen = basicScreen();
    advanceScreen(screen, 3000);
    expect(all(screen, "pacer-stim")).toHaveLength(0);
  });

  it.each([
    [
      "paused",
      (screen: MonitoredScreen): void => {
        click(screen.harness, "soft6");
        click(screen.harness, "soft3");
      },
    ],
    [
      "circuit open",
      (screen: MonitoredScreen): void => {
        changePatient(screen.harness, PADS_OFF);
      },
    ],
    [
      "lead II lost",
      (screen: MonitoredScreen): void => {
        changePatient(screen.harness, NO_ECG_CABLE);
      },
    ],
  ])(
    "C3-PAC-042 C3-PAC-050 C3-PAC-066 C3-PAC-055 hides STIM at once when the pacer is %s",
    (_state, stop) => {
      const screen = runningScreen();
      advanceScreen(screen, 50);
      expect(all(screen, "pacer-stim")).toHaveLength(1);
      stop(screen);
      screen.refresh();
      expect(all(screen, "pacer-stim")).toHaveLength(0);
    },
  );

  it("C3-PAC-043 draws an extra STIM flash of 0.4 s at the intensity step without a pulse, a spike or a lozenge", () => {
    const screen = runningScreen();
    advanceScreen(screen, 50);
    expect(all(screen, "pacer-stim")).toHaveLength(1);
    expect(all(screen, "pacer-spike")).toHaveLength(0);
    expect(all(screen, "pacer-lozenge-large")).toHaveLength(0);
    expect(all(screen, "pacer-lozenge-small")).toHaveLength(0);
    advanceScreen(screen, 450);
    expect(all(screen, "pacer-stim")).toHaveLength(0);
  });

  it("C3-PAC-042 C3-PAC-040 keeps STIM steady while the patient's own rate inhibits the pulses (DEMAND), from 2 escape intervals without a pulse", () => {
    const screen = runningScreen();
    for (let beat = 0; beat < 8; beat += 1) {
      advanceScreen(screen, 500);
      send(screen.harness, { type: "patient.qrs", at: screen.harness.clock.now() });
    }
    advanceScreen(screen, 0);
    expect(pulseTimes(screen.harness)).toHaveLength(0);
    expect(stimNow(screen.harness)).toBe("steady");
    expect(all(screen, "pacer-stim")).toHaveLength(1);
  });

  it("C3-PAC-044 draws the large lozenge of 15 x 15 px 16 px right of the heart's left edge in the row y +6..+20, in the ECG colour, from the pulse for half the RR interval of the HR", () => {
    for (const palette of PALETTES) {
      const screen = runningScreen(PACER_PATIENT, {
        setup: profileWith({ display: { colours: palette } }),
      });
      advanceToPulse(screen);
      const pulse = pulseTimes(screen.harness)[0] ?? 0;
      const lozengeAt = (ms: number): number => {
        advanceScreen(screen, pulse + ms - screen.harness.clock.now());
        return all(screen, "pacer-lozenge-large").length;
      };
      expect([lozengeAt(0), lozengeAt(399), lozengeAt(400)]).toEqual([1, 1, 0]);
      cleanup();
    }
  });

  it("C3-PAC-044 OQ-748 draws the large lozenge for half the RR interval of the displayed HR: 0.6 s at HR 50", () => {
    const screen = basicScreen();
    giveHr(screen.harness, 50);
    click(screen.harness, "soft3");
    detents(screen.harness, 1);
    click(screen.harness, "soft7");
    advanceToPulse(screen);
    const pulse = pulseTimes(screen.harness)[0] ?? 0;
    const lozengeAt = (ms: number): number => {
      advanceScreen(screen, pulse + ms - screen.harness.clock.now());
      return all(screen, "pacer-lozenge-large").length;
    };
    expect([lozengeAt(0), lozengeAt(599), lozengeAt(600)]).toEqual([1, 1, 0]);
  });

  it("C3-PAC-044 C3-SCR-029 draws the lozenge at x 77..91 and y +6..+20 of curve field 1 in the ECG colour", () => {
    for (const palette of PALETTES) {
      const screen = runningScreen(PACER_PATIENT, {
        setup: profileWith({ display: { colours: palette } }),
      });
      advanceToPulse(screen);
      const shown = all(screen, "pacer-lozenge-large")[0];
      const points = (attr(shown, "points") ?? "")
        .split(" ")
        .map((pair) => pair.split(",").map(Number));
      const xs = points.map(([x]) => x ?? 0);
      const ys = points.map(([, y]) => y ?? 0);
      expect([Math.min(...xs), Math.max(...xs)]).toEqual([77, 92]);
      expect([Math.min(...ys), Math.max(...ys)]).toEqual([79, 94]);
      expect(attr(shown, "fill")).toBe(entryOf(SCREEN_THEME, palette).ecg);
      cleanup();
    }
  });

  it("C3-PAC-044 lets the heart symbol, the large lozenge and STIM stand together", () => {
    const screen = afterFirstPulse(CAPTURING);
    const pulse = pulseTimes(screen.harness)[0] ?? 0;
    advanceScreen(screen, pulse + 110 - screen.harness.clock.now());
    send(screen.harness, { type: "patient.qrs", at: screen.harness.clock.now() });
    advanceScreen(screen, 50);
    expect(all(screen, "pacer-lozenge-large")).toHaveLength(1);
    expect(all(screen, "pacer-stim")).toHaveLength(1);
    expect(screen.view.container.querySelector("[data-symbol='heart']")).not.toBeNull();
  });
});

describe("the markers while the pacer runs in the background", () => {
  it("C3-PAC-091 draws STIM, the large lozenge, the spikes and the small lozenges on the monitoring curves in monitoring mode", () => {
    const screen = afterFirstPulse();
    click(screen.harness, "monitor");
    const pulse = pulseTimes(screen.harness)[0] ?? 0;
    advanceScreen(screen, pulse + 200 - screen.harness.clock.now());
    expect(screen.view.container.querySelector("[data-testid='pacer-panel']")).toBeNull();
    expect(all(screen, "pacer-stim")).toHaveLength(1);
    expect(all(screen, "pacer-lozenge-large")).toHaveLength(1);
    expect(all(screen, "pacer-lozenge-small")).toHaveLength(1);
    expect(all(screen, "pacer-spike").length).toBeGreaterThanOrEqual(1);
  });

  it("C3-PAC-091 C3-PAC-045 draws the spikes in every curve field that shows a lead of the ECG cable and in no other", () => {
    const screen = afterFirstPulse();
    click(screen.harness, "monitor");
    screen.refresh();
    const labels = [...screen.view.container.querySelectorAll("[data-testid='curve-labels']")].map(
      (group) => group.querySelector("text")?.textContent,
    );
    expect(labels).toEqual(["IIauto", "III", "Pleth", "CO2"]);
    const rows = [...new Set(all(screen, "pacer-spike").map((spike) => attr(spike, "y")))];
    expect(rows.sort()).toEqual(
      [fieldRect("curve1").y + 17, fieldRect("curve2").y + 17].map(String).sort(),
    );
    expect(
      all(screen, "pacer-lozenge-small").every((lozenge) => {
        const ys = (attr(lozenge, "points") ?? "")
          .split(" ")
          .map((pair) => Number(pair.split(",")[1]));
        return Math.min(...ys) === fieldRect("curve1").y + 89;
      }),
    ).toBe(true);
  });

  it("C3-PAC-091 C3-PAC-048 draws no spike in curve field 1 in monitoring mode once it shows DEauto, because lead II is lost", () => {
    const screen = afterFirstPulse();
    click(screen.harness, "monitor");
    screen.refresh();
    const upper = String(fieldRect("curve1").y + 17);
    expect(all(screen, "pacer-spike").map((spike) => attr(spike, "y"))).toContain(upper);
    changePatient(screen.harness, NO_ECG_CABLE);
    screen.refresh();
    expect(
      screen.view.container.querySelector("[data-testid='curve-labels'] text")?.textContent,
    ).toBe("DEauto");
    expect(all(screen, "pacer-spike").map((spike) => attr(spike, "y"))).not.toContain(upper);
    expect(all(screen, "pacer-lozenge-small")).toHaveLength(0);
  });

  it("C3-PAC-091 draws no STIM and no large lozenge once the pacer is switched off for AED mode", () => {
    const screen = runningScreen();
    advanceScreen(screen, 100);
    expect(all(screen, "pacer-stim")).toHaveLength(1);
    click(screen.harness, "aed");
    click(screen.harness, "soft4");
    advanceScreen(screen, 100);
    expect(all(screen, "pacer-stim")).toHaveLength(0);
    expect(all(screen, "pacer-lozenge-large")).toHaveLength(0);
  });
});
