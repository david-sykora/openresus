import { cleanup, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeClock } from "@openresus/device-sdk";
import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";

import { monitoringAt, viewOf as monitorView } from "../monitoring/monitoring.test-support.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { ManualScheduler, installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { areaWithPanel } from "./field-layout.js";
import { sweepConfigOf } from "./sweep.js";
import { fieldsOf } from "./waveform-fields.js";
import { WaveformSweeps } from "./WaveformSweeps.js";

import type * as SweepModule from "./sweep.js";
import type { FieldView } from "./waveform-fields.js";

vi.mock("./sweep.js", async (importOriginal) => {
  const original = await importOriginal<typeof SweepModule>();
  return { ...original, sweepConfigOf: vi.fn(original.sweepConfigOf) };
});

beforeEach(installCanvasStub);
afterEach(() => {
  cleanup();
  restoreCanvas();
  vi.mocked(sweepConfigOf).mockClear();
});

const i18n = createTranslator({ locale: "en", catalogues });
const patient = monitoredPatient();

function fieldsAt(
  untilMs: number,
  settings = monitorB8FactoryProfile,
  set = patient,
): readonly FieldView[] {
  const view = monitorView(monitoringAt(set, untilMs, settings), set, settings);
  return fieldsOf(settings, areaWithPanel(false), i18n, view);
}

describe("MonitorB8 sweeps keep running when what a trace shows changes", () => {
  it("B8-ECG-006 B8-ECG-043 a lead chosen in the menu, a message and a trace that goes flat do not restart a sweep: the configuration of each canvas is made once", () => {
    const [fields, setFields] = createSignal(fieldsAt(30_000));
    render(() => (
      <WaveformSweeps
        fields={fields()}
        originMs={0}
        clock={createFakeClock(0)}
        patient={() => patient}
        scheduler={new ManualScheduler()}
      />
    ));
    expect(vi.mocked(sweepConfigOf)).toHaveBeenCalledTimes(4);
    const settings = {
      ...monitorB8FactoryProfile,
      ecg: { ...monitorB8FactoryProfile.ecg, ecg1Lead: "aVR" as const, size: "2x" as const },
    };
    setFields(fieldsAt(30_000, settings));
    expect(vi.mocked(sweepConfigOf)).toHaveBeenCalledTimes(4);
    const lost = monitoredPatient({ attachments: { ecgLeads: { set: "none", off: [] } } });
    setFields(fieldsAt(30_000, settings, lost));
    expect(vi.mocked(sweepConfigOf)).toHaveBeenCalledTimes(4);
  });

  it("B8-ECG-014 a new sweep speed makes a new configuration for the fields that have the speed and for those only", () => {
    const [fields, setFields] = createSignal(fieldsAt(30_000));
    render(() => (
      <WaveformSweeps
        fields={fields()}
        originMs={0}
        clock={createFakeClock(0)}
        patient={() => patient}
        scheduler={new ManualScheduler()}
      />
    ));
    const settings = {
      ...monitorB8FactoryProfile,
      ecg: { ...monitorB8FactoryProfile.ecg, hemoSweepSpeedMmPerS: 50 as const },
    };
    setFields(fieldsAt(30_000, settings));
    expect(vi.mocked(sweepConfigOf)).toHaveBeenCalledTimes(4 + 3);
  });

  it("B8-ECG-003 a field without a row has no canvas", () => {
    const limb3 = monitoredPatient({ attachments: { ecgLeads: { set: "limb3", off: [] } } });
    render(() => (
      <WaveformSweeps
        fields={fieldsAt(30_000, monitorB8FactoryProfile, limb3)}
        originMs={0}
        clock={createFakeClock(0)}
        patient={() => limb3}
        scheduler={new ManualScheduler()}
      />
    ));
    expect(document.querySelectorAll("[data-testid='sweep-canvas']")).toHaveLength(3);
  });
});
