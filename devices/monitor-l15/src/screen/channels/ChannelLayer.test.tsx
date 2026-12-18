import { cleanup, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { PatientSnapshot } from "@openresus/protocol";

import { send, snapshotOf } from "../../machine/harness.test-support.js";
import { monitoredMachine, showPatient } from "../../monitoring/rig.test-support.js";
import { profileWithChannels } from "../monitoring.test-support.js";
import { patientWith } from "../patient.test-support.js";
import { ChannelLayer } from "./ChannelLayer.js";
import {
  canvasAtTop,
  installRecordingCanvas,
  restoreCanvas,
} from "./recording-canvas.test-support.js";

import type { Harness } from "../../machine/harness.test-support.js";
import type { MachineSnapshot } from "../../machine/index.js";
import type { SetupProfile } from "../../setup-profile.js";
import type { PatientOverrides } from "../patient.test-support.js";
import type { RecordedCanvas } from "./recording-canvas.test-support.js";

/** A frame trigger the test fires by hand. */
class ManualScheduler implements FrameScheduler {
  private readonly callbacks = new Map<number, () => void>();
  private next = 1;

  request(callback: () => void): number {
    this.callbacks.set(this.next, callback);
    this.next += 1;
    return this.next - 1;
  }

  cancel(handle: number): void {
    this.callbacks.delete(handle);
  }

  fire(): void {
    const pending = [...this.callbacks.values()];
    this.callbacks.clear();
    for (const callback of pending) {
      callback();
    }
  }
}

const CHANNEL_1 = 17;
const CHANNEL_2 = 165;
const CHANNEL_3 = 285;
let canvases: readonly RecordedCanvas[] = [];

beforeEach(() => {
  canvases = installRecordingCanvas();
});

afterEach(() => {
  cleanup();
  restoreCanvas();
});

interface Fixture {
  readonly harness: Harness;
  readonly scheduler: ManualScheduler;
  readonly setPatient: (patient: PatientSnapshot | undefined) => void;
  readonly frame: () => void;
}

function renderLayer(profile: SetupProfile, overrides: PatientOverrides = {}): Fixture {
  const harness = monitoredMachine(overrides, { setup: profile });
  const [snapshot, setSnapshot] = createSignal<MachineSnapshot>(snapshotOf(harness));
  const [patient, setPatient] = createSignal<PatientSnapshot | undefined>(patientWith(overrides));
  harness.actor.subscribe((next) => {
    setSnapshot(next);
  });
  const scheduler = new ManualScheduler();
  render(() => (
    <ChannelLayer
      snapshot={snapshot}
      patient={patient}
      clock={harness.clock}
      scheduler={scheduler}
    />
  ));
  return {
    harness,
    scheduler,
    setPatient,
    frame: (): void => {
      harness.clock.advanceBy(100);
      scheduler.fire();
    },
  };
}

function strokesOf(top: number): RecordedCanvas["context"] {
  const entry = canvasAtTop(canvases, top);
  if (entry === undefined) {
    throw new Error(`No canvas at ${String(top)}`);
  }
  return entry.context;
}

describe("channel layer", () => {
  it("L15-SCR-003 makes one canvas for channel 1 and none for channels set to none", () => {
    renderLayer(profileWithChannels("none", "none"));
    expect(canvases).toHaveLength(1);
    expect(canvases[0]?.canvas.style.left).toBe("126px");
    expect(canvases[0]?.canvas.style.top).toBe("17px");
  });

  it("L15-SCR-016 draws the ECG trace of channel 1 with a 2 px stroke in the ECG colour (L15-SCR-061)", () => {
    const fixture = renderLayer(profileWithChannels("none", "none"));
    fixture.frame();
    const traced = strokesOf(CHANNEL_1).traced();
    expect(traced.length).toBeGreaterThan(10);
    expect(traced.every((stroke) => stroke.lineWidth === 2)).toBe(true);
    expect(traced.every((stroke) => stroke.colour === "#74C62C")).toBe(true);
  });

  it("L15-SCR-005 erases ahead of the write point as the sweep goes on", () => {
    const fixture = renderLayer(profileWithChannels("none", "none"));
    fixture.frame();
    expect(strokesOf(CHANNEL_1).clears.length).toBeGreaterThan(0);
  });

  it("L15-SCR-004 writes channel 1 at 93.6 px per second", () => {
    const fixture = renderLayer(profileWithChannels("none", "none"));
    fixture.frame();
    const writePoint = (): number => strokesOf(CHANNEL_1).traced().at(-1)?.x2 ?? 0;
    const before = writePoint();
    fixture.harness.clock.advanceBy(1000);
    fixture.scheduler.fire();
    expect((writePoint() - before + 514) % 514).toBeCloseTo(93.6, 0);
  });

  it("L15-SCR-017 draws the pleth in channel 2 and L15-SCR-018 the capnogram in channel 3", () => {
    const fixture = renderLayer(profileWithChannels("spo2", "co2"), {
      attachments: { co2Line: true },
    });
    fixture.harness.clock.advanceBy(18_000);
    fixture.frame();
    expect(canvasAtTop(canvases, CHANNEL_2)).toBeDefined();
    expect(canvasAtTop(canvases, CHANNEL_3)).toBeDefined();
    fixture.frame();
    expect(
      strokesOf(CHANNEL_2)
        .traced()
        .every((stroke) => stroke.colour === "#77ABDF"),
    ).toBe(true);
  });

  it("L15-SCR-037 and L15-SCR-090 draw the 13 px dashed baseline of channel 1 in place of the trace when a lead is off", () => {
    const fixture = renderLayer(profileWithChannels("none", "none"), {
      attachments: { ecgLeads: { set: "limb5", off: ["RA"] } },
    });
    fixture.harness.clock.advanceBy(1000);
    const context = strokesOf(CHANNEL_1);
    context.forget();
    fixture.frame();
    expect(context.dashed().length).toBeGreaterThan(0);
    expect(context.dashed()[0]).toMatchObject({ lineWidth: 1, dash: [13, 13] });
    expect(context.traced()).toEqual([]);
  });

  it("L15-SCR-092 draws the CO2 zero line thin, dim and solid once the module initialised", () => {
    const fixture = renderLayer(profileWithChannels("none", "co2"), {
      attachments: { co2Line: true },
    });
    fixture.harness.clock.advanceBy(18_000);
    strokesOf(CHANNEL_3).forget();
    fixture.frame();
    const dashes = strokesOf(CHANNEL_3).dashed();
    expect(dashes.at(-1)?.dash[0]).toBeGreaterThan(514);
    expect(dashes.at(-1)).toMatchObject({ lineWidth: 1, colour: "#3A3A3A" });
  });

  it("L15-CO2-001 sweeps a flat line at mid scale while the module initializes", () => {
    const fixture = renderLayer(profileWithChannels("none", "co2"));
    showPatient(fixture.harness, { attachments: { co2Line: true } });
    fixture.setPatient(patientWith({ attachments: { co2Line: true } }));
    const context = strokesOf(CHANNEL_3);
    context.forget();
    fixture.frame();
    expect(context.dashed()).toEqual([]);
    const traced = context.traced();
    expect(traced.length).toBeGreaterThan(0);
    expect(new Set(traced.map((stroke) => stroke.y1))).toEqual(new Set([traced[0]?.y1]));
    expect(traced[0]?.y1).toBeCloseTo(CHANNEL_3 + 65, 0);
  });

  it("L15-CO2-003 draws the capnogram trace after the first breath", () => {
    const fixture = renderLayer(profileWithChannels("none", "co2"), {
      attachments: { co2Line: true },
    });
    fixture.harness.clock.advanceBy(18_000);
    send(fixture.harness, {
      type: "co2.breath",
      startedAtMs: fixture.harness.clock.now(),
      peakMmHg: 40,
    });
    fixture.frame();
    fixture.frame();
    expect(strokesOf(CHANNEL_3).traced().length).toBeGreaterThan(5);
  });

  it("L15-SCR-063 does not make the canvas again for a patient update that changes nothing", () => {
    const fixture = renderLayer(profileWithChannels("none", "none"));
    fixture.frame();
    const count = canvases.length;
    fixture.setPatient(patientWith({ vitals: { hr: 81 } }));
    fixture.frame();
    expect(canvases).toHaveLength(count);
  });

  it("L15-SCR-037 draws the channel again, dashed, when the lead comes off", () => {
    const fixture = renderLayer(profileWithChannels("none", "none"));
    fixture.frame();
    expect(strokesOf(CHANNEL_1).dashed()).toEqual([]);
    strokesOf(CHANNEL_1).forget();
    const off: PatientOverrides = { attachments: { ecgLeads: { set: "limb5", off: ["LL"] } } };
    showPatient(fixture.harness, off);
    fixture.setPatient(patientWith(off));
    fixture.harness.clock.advanceBy(700);
    fixture.frame();
    expect(strokesOf(CHANNEL_1).dashed().length).toBeGreaterThan(0);
  });

  it("L15-MAN-026 clears channel 1 at a shock and draws it again from the left edge", () => {
    const fixture = renderLayer(profileWithChannels("none", "none"));
    fixture.harness.clock.advanceBy(7000);
    fixture.frame();
    send(fixture.harness, { type: "press.charge" });
    fixture.harness.clock.advanceBy(5700);
    send(fixture.harness, { type: "press.shock" });
    const context = strokesOf(CHANNEL_1);
    context.forget();
    fixture.harness.clock.advanceBy(1000);
    fixture.scheduler.fire();
    const traced = context.traced();
    expect(Math.min(...traced.map((stroke) => Math.min(stroke.x1, stroke.x2)))).toBeLessThan(127);
    expect(Math.max(...traced.map((stroke) => Math.max(stroke.x1, stroke.x2)))).toBeCloseTo(
      126 + 93.6,
      0,
    );
  });
});
