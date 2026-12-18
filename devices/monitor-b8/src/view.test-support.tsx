import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { createTestHost } from "./host.test-support.js";
import { deviceLayout } from "./layout.generated.js";
import { MonitorB8View } from "./MonitorB8View.js";
import { createMonitorB8Runtime } from "./runtime.js";
import { ManualScheduler, installCanvasStub, restoreCanvas } from "./screen/canvas.test-support.js";

import type { TestHost } from "./host.test-support.js";
import type { MonitorB8RuntimeOptions, MonitorB8Runtime } from "./runtime.js";

/** What the view tests choose. */
export interface RenderOptions {
  readonly setup?: MonitorB8SetupProfile;
  readonly locale?: string;
  readonly runtime?: MonitorB8RuntimeOptions;
  /** The patient the server gave to the device before the first press; none by default. */
  readonly patient?: PatientSnapshot;
}

/** A rendered view with the host and the runtime behind it. */
export interface RenderedDevice {
  readonly view: ReturnType<typeof render>;
  readonly host: TestHost;
  readonly runtime: MonitorB8Runtime;
  /** The frame trigger of the sweeps; a test fires it by hand. */
  readonly scheduler: ManualScheduler;
}

const runtimes: MonitorB8Runtime[] = [];

/** A pointer position on the page. */
export interface ClientPoint {
  readonly clientX: number;
  readonly clientY: number;
}

/** The rectangle the screen has on the page in the tests: the display area at stage scale 1. */
export const SCREEN_RECT = deviceLayout.elements.display_area;

/**
 * Boundary stubs of jsdom, which has no layout and no pointer capture: the touch layer measures as
 * the display area at stage scale 1 (B8-CTL-011) and the knob as its layout element.
 */
export function stubBrowser(): void {
  installCanvasStub();
  HTMLElement.prototype.setPointerCapture = (): void => undefined;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ): DOMRect {
    const knob = this.getAttribute("data-element-id") === "knob";
    const box = knob ? deviceLayout.elements.knob : SCREEN_RECT;
    return new DOMRect(box.x, box.y, box.width, box.height);
  });
}

/**
 * Renders the view of a device that runs on a test host.
 *
 * @param options - The profile, the language and the seams of the runtime.
 * @returns The rendered view, the host and the runtime.
 */
export function renderDevice(options: RenderOptions = {}): RenderedDevice {
  const host = createTestHost(options.setup ?? monitorB8FactoryProfile);
  if (options.patient !== undefined) {
    host.setPatient(options.patient);
  }
  const runtime = createMonitorB8Runtime(host.context, {
    wallClock: host.wallClock,
    ...options.runtime,
  });
  runtimes.push(runtime);
  const i18n = createTranslator({ locale: options.locale ?? "en", catalogues });
  const scheduler = new ManualScheduler();
  const view = render(() => <MonitorB8View runtime={runtime} i18n={i18n} scheduler={scheduler} />);
  return { view, host, runtime, scheduler };
}

/** Removes the rendered views, stops the runtimes and restores the stubs. */
export function cleanupDevices(): void {
  cleanup();
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
  restoreCanvas();
  vi.restoreAllMocks();
}

/** The client position of a point of the screen in logical px, with the display area at stage scale 1. */
export function clientOf(x: number, y: number): ClientPoint {
  return {
    clientX: SCREEN_RECT.x + (x / 1280) * SCREEN_RECT.width,
    clientY: SCREEN_RECT.y + (y / 1024) * SCREEN_RECT.height,
  };
}

/** A profile with the instant start, so that a press of the button shows the normal screen at once. */
export const INSTANT_PROFILE: MonitorB8SetupProfile = {
  ...monitorB8FactoryProfile,
  simulation: { ...monitorB8FactoryProfile.simulation, startMode: "instant" },
};

/**
 * Renders the view and presses the on/standby button, so that the normal screen shows.
 *
 * @param options - The profile (the instant start by default), the language and the seams.
 * @returns The rendered view.
 */
export function renderOnDevice(options: RenderOptions = {}): RenderedDevice {
  const device = renderDevice({ setup: INSTANT_PROFILE, ...options });
  const button = device.view.container.querySelector('[data-element-id="power_button"]');
  if (button === null) {
    throw new Error("The device has no on/standby button");
  }
  fireEvent.pointerDown(button, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(button, { pointerId: 1, button: 0 });
  return device;
}

/**
 * A touch at a point of the screen with the touch layer: the press and the release.
 *
 * @param device - The rendered device.
 * @param x - Logical px of the screen.
 * @param y - Logical px of the screen.
 */
export function touchAt(device: RenderedDevice, x: number, y: number): void {
  const surface = device.view.getByTestId("monitor-b8-touch");
  fireEvent.pointerDown(surface, { pointerId: 7, button: 0, ...clientOf(x, y) });
  fireEvent.pointerUp(surface, { pointerId: 7, button: 0, ...clientOf(x, y) });
}

/**
 * Only the press of a touch; the release follows with {@link releaseAt}.
 *
 * @param device - The rendered device.
 * @param x - Logical px of the screen.
 * @param y - Logical px of the screen.
 */
export function pressAt(device: RenderedDevice, x: number, y: number): void {
  const surface = device.view.getByTestId("monitor-b8-touch");
  fireEvent.pointerDown(surface, { pointerId: 7, button: 0, ...clientOf(x, y) });
}

/**
 * The release of a touch.
 *
 * @param device - The rendered device.
 * @param x - Logical px of the screen.
 * @param y - Logical px of the screen.
 */
export function releaseAt(device: RenderedDevice, x: number, y: number): void {
  const surface = device.view.getByTestId("monitor-b8-touch");
  fireEvent.pointerUp(surface, { pointerId: 7, button: 0, ...clientOf(x, y) });
}
