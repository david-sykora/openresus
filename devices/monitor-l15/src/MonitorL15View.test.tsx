import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  createFakeClock,
  createRecordingAudioService,
  createSeededRng,
} from "@openresus/device-sdk";
import type { DeviceContext } from "@openresus/device-sdk";
import { catalogues, createTranslator } from "@openresus/i18n";
import { DeviceInstanceIdSchema, FACTORY_SETUP_PROFILE_ID } from "@openresus/protocol";
import type { MonitorL15DeviceCommand, PatientSnapshot } from "@openresus/protocol";

import { BOOT_MS } from "./machine/harness.test-support.js";
import { MonitorL15View } from "./MonitorL15View.js";
import { createMonitorRuntime } from "./runtime.js";
import {
  installRecordingCanvas,
  restoreCanvas,
} from "./screen/channels/recording-canvas.test-support.js";
import { patientWith } from "./screen/patient.test-support.js";
import { factoryProfile } from "./setup-profile.js";

import type { MonitorRuntime } from "./runtime.js";
import type { SetupProfile } from "./setup-profile.js";

const VIEW_SOURCE = Object.values(
  import.meta.glob<string>("./MonitorL15View.tsx", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).join("");

const i18n = createTranslator({ locale: "en", catalogues });
const runtimes: MonitorRuntime[] = [];

beforeEach(() => {
  installRecordingCanvas();
});

afterEach(() => {
  cleanup();
  restoreCanvas();
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

/** The rendered view with the machine behind it. */
interface RenderedView {
  readonly view: ReturnType<typeof render>;
  readonly runtime: MonitorRuntime;
  readonly clock: ReturnType<typeof createFakeClock>;
}

function renderView(): RenderedView {
  const clock = createFakeClock(0);
  const [patient] = createSignal<PatientSnapshot | undefined>(undefined);
  const context: DeviceContext<SetupProfile, MonitorL15DeviceCommand> = {
    clock,
    rng: createSeededRng(1),
    audio: createRecordingAudioService(clock),
    i18n,
    setupProfileId: FACTORY_SETUP_PROFILE_ID,
    deviceInstanceId: DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174077"),
    setup: factoryProfile,
    patient,
    sendAction: () => undefined,
    logEvent: () => undefined,
    reportStatus: () => undefined,
    commands: { subscribe: () => () => undefined },
  };
  const runtime = createMonitorRuntime(context);
  runtimes.push(runtime);
  const view = render(() => (
    <MonitorL15View runtime={runtime} i18n={i18n} patient={patient} clock={clock} />
  ));
  return { view, runtime, clock };
}

describe("MonitorL15View", () => {
  it("fills the stage with its root, which is the art rectangle: inset 0 and no STAGE_WIDTH or STAGE_HEIGHT", () => {
    const { view } = renderView();
    const root = view.getByTestId("monitor-l15");
    expect(root.getAttribute("style")).toBe("inset: 0px;");
    expect(VIEW_SOURCE).not.toMatch(/STAGE_(WIDTH|HEIGHT)/u);
  });

  it("L15-CTL-052 is focusable so the keyboard works once the stage was clicked", () => {
    const { view } = renderView();
    expect(view.getByTestId("monitor-l15").getAttribute("tabindex")).toBe("-1");
  });

  it("L15-SCR-002 places the screen in the display area of the layout", () => {
    const { view } = renderView();
    const subStage = view.getByTestId("sub-stage");
    expect(subStage.style.width).toBe("640px");
    expect(subStage.style.height).toBe("480px");
    expect(view.getByTestId("screen")).toBeTruthy();
  });

  it("L15-CTL-001 turns the device on with the ON hotspot and shows the white frame", () => {
    const { view, runtime } = renderView();
    const button = view.getByRole("button", { name: "ON" });
    fireEvent.keyDown(button, { key: "Enter" });
    fireEvent.keyUp(button, { key: "Enter" });
    expect(runtime.status().powered).toBe(true);
    expect(view.queryByTestId("white-frame")).not.toBeNull();
  });

  it("L15-CTL-052 treats Escape on the stage as HOME SCREEN and closes the menu", () => {
    const { view, runtime, clock } = renderView();
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    clock.advanceBy(BOOT_MS);
    runtime.send({ type: "press.options" });
    runtime.send({ type: "release.options" });
    expect(view.queryByTestId("menu-panel")).not.toBeNull();
    fireEvent.keyDown(view.getByTestId("monitor-l15"), { key: "Escape" });
    expect(view.queryByTestId("menu-panel")).toBeNull();
  });

  it("L15-CTL-052 ignores other keys on the stage", () => {
    const { view, runtime, clock } = renderView();
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    clock.advanceBy(BOOT_MS);
    runtime.send({ type: "press.options" });
    runtime.send({ type: "release.options" });
    fireEvent.keyDown(view.getByTestId("monitor-l15"), { key: "a" });
    expect(view.queryByTestId("menu-panel")).not.toBeNull();
  });

  it("L15-SCR-003 draws the waveform channels from the home screen on, not in the boot frames", () => {
    const { view, runtime, clock } = renderView();
    expect(view.queryByTestId("channel-layer")).toBeNull();
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    expect(view.queryByTestId("channel-layer")).toBeNull();
    clock.advanceBy(BOOT_MS);
    expect(view.queryByTestId("channel-layer")).not.toBeNull();
    expect(view.getAllByTestId("sweep-canvas")).toHaveLength(1);
  });

  it("L15-SCR-016 keeps channel 1 under an open menu", () => {
    const { view, runtime, clock } = renderView();
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    clock.advanceBy(BOOT_MS);
    runtime.send({ type: "press.options" });
    runtime.send({ type: "release.options" });
    expect(view.queryByTestId("menu-panel")).not.toBeNull();
    expect(view.getAllByTestId("sweep-canvas")).toHaveLength(1);
  });

  it("L15-SCR-003 removes the channels when the device is switched off", () => {
    const { view, runtime, clock } = renderView();
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    clock.advanceBy(BOOT_MS);
    runtime.send({ type: "press.on" });
    clock.advanceBy(2000);
    runtime.send({ type: "release.on" });
    expect(runtime.status().powered).toBe(false);
    expect(view.queryByTestId("channel-layer")).toBeNull();
  });

  it("L15-SYN-008 keeps the channel canvas sweeping under the blank screen of a synchronised discharge", () => {
    const { view, runtime, clock } = renderView();
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    runtime.send({ type: "patient.updated", snapshot: patientWith() });
    clock.advanceBy(BOOT_MS);
    for (const control of ["sync", "charge"] as const) {
      runtime.send({ type: `press.${control}` });
      runtime.send({ type: `release.${control}` });
    }
    clock.advanceBy(5700);
    const canvas = view.getByTestId("sweep-canvas");
    runtime.send({ type: "press.shock" });
    clock.advanceBy(20);
    runtime.send({ type: "qrs.detected", at: clock.now() - 20, qrsMs: 90 });
    expect(view.queryByTestId("sync-blank")).not.toBeNull();
    expect(view.getByTestId("sweep-canvas")).toBe(canvas);
    clock.advanceBy(350);
    expect(view.queryByTestId("sync-blank")).toBeNull();
    expect(view.getByTestId("sweep-canvas")).toBe(canvas);
  });
});
