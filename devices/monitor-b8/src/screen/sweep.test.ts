import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/device-sdk";
import { planSweep, sweepSpeedPxPerMs, writePositionPx } from "@openresus/device-sdk/sweep";
import type { EraseCommand, PolylineCommand, SweepConfig } from "@openresus/device-sdk/sweep";
import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { areaWithPanel } from "./field-layout.js";
import { ERASE_GAP_PX, PX_PER_MM, TRACE_LINE_PX, sweepConfigOf } from "./sweep.js";
import { SCREEN_THEME } from "./theme.js";
import { fieldsOf } from "./waveform-fields.js";

import type { FieldView } from "./waveform-fields.js";

const i18n = createTranslator({ locale: "en", catalogues });

/** The four fields of a profile with the waveform area with or without a panel. */
function fields(
  settings: MonitorB8SetupProfile = monitorB8FactoryProfile,
  panelOpen = false,
): ReadonlyMap<string, FieldView> {
  return new Map(
    fieldsOf(settings, areaWithPanel(panelOpen), i18n).map((field) => [field.id, field]),
  );
}

function configOf(field: FieldView | undefined, originMs = 0): SweepConfig {
  if (field === undefined) {
    throw new Error("The test asks for a field that the screen lacks");
  }
  return sweepConfigOf(field, SCREEN_THEME[field.colour], originMs);
}

function erasesOf(config: SweepConfig, previousMs: number, nowMs: number): readonly EraseCommand[] {
  const first = planSweep(config, undefined, previousMs);
  return planSweep(config, first.state, nowMs).commands.filter(
    (command): command is EraseCommand => command.kind === "erase",
  );
}

describe("MonitorB8 sweep", () => {
  it("B8-SCR-002 the panel pixel is 0.294 mm: pxPerMm is 3.401, 25 mm/s is 85.0 px/s, 12.5 is 42.5, 6.25 is 21.3 and 1 mV at 10 mm/mV is 34.0 px", () => {
    expect(PX_PER_MM).toBeCloseTo(3.401, 3);
    expect(PX_PER_MM * 25).toBeCloseTo(85.0, 1);
    expect(PX_PER_MM * 12.5).toBeCloseTo(42.5, 1);
    expect(PX_PER_MM * 6.25).toBeCloseTo(21.3, 1);
    expect(PX_PER_MM * 10).toBeCloseTo(34.0, 1);
    expect(1280 * 0.294).toBeCloseTo(376.3, 1);
  });

  it("B8-SCR-004 B8-SCR-032 the canvas of a field is sized exactly to the field and the speed is the speed in mm/s of the settings times pxPerMm, never a viewport size", () => {
    const ecg = configOf(fields().get("ecg1"));
    expect(ecg.rect).toEqual({ x: 0, y: 108, width: 959, height: 106 });
    expect(ecg.pxPerMm).toBe(PX_PER_MM);
    expect(ecg.speedMmPerS).toBe(25);
    expect(sweepSpeedPxPerMs(ecg) * 1000).toBeCloseTo(85.0, 1);
    const co2 = configOf(fields().get("co2"));
    expect(co2.rect).toEqual({ x: 0, y: 533, width: 959, height: 213 });
    expect(co2.speedMmPerS).toBe(6.25);
    expect(sweepSpeedPxPerMs(co2) * 1000).toBeCloseTo(21.3, 1);
  });

  it.each([6.25, 12.5, 25, 50] as const)(
    "B8-SCR-032 B8-ECG-014 the ECG and pleth fields sweep at the Hemo Sweep Speed %s mm/s of the settings in force, the CO2 field keeps its own speed",
    (speed) => {
      const settings = {
        ...monitorB8FactoryProfile,
        ecg: { ...monitorB8FactoryProfile.ecg, hemoSweepSpeedMmPerS: speed },
      };
      const all = fields(settings);
      for (const id of ["ecg1", "ecg2", "pleth"]) {
        expect(sweepSpeedPxPerMs(configOf(all.get(id))) * 1000).toBeCloseTo(speed * PX_PER_MM, 6);
      }
      expect(configOf(all.get("co2")).speedMmPerS).toBe(6.25);
    },
  );

  it.each([0.625, 6.25, 12.5, 25, 50] as const)(
    "B8-SCR-032 B8-CO2-007 the CO2 field sweeps at the CO2 Sweep Speed %s mm/s of the settings in force",
    (speed) => {
      const settings = {
        ...monitorB8FactoryProfile,
        co2: { ...monitorB8FactoryProfile.co2, sweepSpeedMmPerS: speed },
      };
      expect(configOf(fields(settings).get("co2")).speedMmPerS).toBe(speed);
      expect(configOf(fields(settings).get("ecg1")).speedMmPerS).toBe(25);
    },
  );

  it("B8-SCR-031 the write point is at (t x 85.0 px/s) mod the width of the area after a time t of the injected clock, and wraps to the left edge at the right edge", () => {
    const clock = createFakeClock(0);
    const config = configOf(fields().get("ecg1"), clock.now());
    clock.advanceBy(1000);
    expect(writePositionPx(config, clock.now())).toBeCloseTo(85.03, 1);
    const periodMs = 959 / sweepSpeedPxPerMs(config);
    clock.advanceBy(periodMs - 1000 - 1);
    expect(writePositionPx(config, clock.now())).toBeCloseTo(959 - sweepSpeedPxPerMs(config), 3);
    clock.advanceBy(1);
    expect(writePositionPx(config, clock.now())).toBeCloseTo(0, 6);
  });

  it("B8-SCR-031 a gap of 21 px moves ahead of the write point and erases the previous sweep; the trace is 2 px wide", () => {
    expect(ERASE_GAP_PX).toBe(21);
    expect(TRACE_LINE_PX).toBe(2);
    const config = configOf(fields().get("ecg1"));
    expect(config.eraseGapPx).toBe(21);
    expect(config.lineWidth).toBe(2);
    const [erase] = erasesOf(config, 1000, 1100);
    const speed = sweepSpeedPxPerMs(config);
    expect(erase?.x).toBeCloseTo(1000 * speed + 21, 0);
    expect((erase?.x ?? 0) + (erase?.width ?? 0)).toBeCloseTo(1100 * speed + 21, 0);
  });

  it("B8-SCR-031 the trace of a field without a signal is the flat line, written like a trace from the left edge: every point at the baseline of the field", () => {
    const config = configOf(fields().get("ecg1"));
    const plan = planSweep(config, undefined, 1000);
    const lines = plan.commands.filter(
      (command): command is PolylineCommand => command.kind === "polyline",
    );
    expect(lines.length).toBeGreaterThan(0);
    const points = lines.flatMap((line) => line.points);
    expect(points[0]?.x).toBeCloseTo(0, 1);
    // The commands are in the coordinates of the surface: the top of the field (108) plus the baseline (53, OQ-1425).
    expect(new Set(points.map((point) => point.y))).toEqual(new Set([108 + 53]));
    expect(lines.every((line) => line.colour === SCREEN_THEME.ecg && line.lineWidth === 2)).toBe(
      true,
    );
  });

  it("B8-SCR-005 the plan is a pure function of the configuration and the time: the same inputs give the same commands", () => {
    const config = configOf(fields().get("pleth"), 250);
    expect(planSweep(config, undefined, 4000)).toEqual(planSweep(config, undefined, 4000));
  });

  it("B8-SCR-033 a change of the waveform-area width gives every field a new configuration at the new left edge: the area is x 642..958, the write point restarts at 0 at the new origin and the trace is drawn from the start", () => {
    const wide = configOf(fields().get("ecg1"), 0);
    const narrow = configOf(fields(monitorB8FactoryProfile, true).get("ecg1"), 5000);
    expect(narrow).not.toBe(wide);
    expect(narrow.rect).toEqual({ x: 642, y: 108, width: 317, height: 106 });
    expect(writePositionPx(wide, 5000)).toBeGreaterThan(400);
    expect(writePositionPx(narrow, 5000)).toBe(0);
    const plan = planSweep(narrow, undefined, 5500);
    const points = plan.commands.flatMap((command) =>
      command.kind === "polyline" ? command.points : [],
    );
    expect(points[0]?.x).toBeCloseTo(642, 1);
    expect(points.at(-1)?.x).toBeCloseTo(642 + 500 * sweepSpeedPxPerMs(narrow), 0);
    for (const field of fields(monitorB8FactoryProfile, true).values()) {
      expect(configOf(field).rect.x).toBe(642);
      expect(configOf(field).rect.width).toBe(317);
    }
  });
});
