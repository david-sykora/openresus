import { render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { FakeClock } from "@openresus/kernel";

import { createTestServices } from "../../device-host/services.test-support.js";
import { deviceRegistry } from "../../devices/registry.js";
import { TranslatorContext } from "../../i18n/translator-context.js";
import { ServicesContext } from "../../services/services-context.js";
import { createFakeInstructorClient } from "../client/fake-instructor-client.test-support.js";
import { fakeWindow } from "../device/device.test-support.js";
import { Dock } from "../dock/Dock.js";

import type { AppServices } from "../../services/app-services.js";
import type {
  FakeClient,
  FakeClientOptions,
} from "../client/fake-instructor-client.test-support.js";
import type { Component } from "solid-js";

/** The run starts at this session time in the tests that run (run time = session time - 40 s). */
export const RUN_STARTED_MS = 40_000;

/** The session time a test starts at: one minute and forty seconds of run time have passed. */
export const NOW_MS = 100_000;

/** Options of {@link renderBar}. */
export interface RenderBarOptions {
  readonly startedAtMs?: number | null;
  /** The session time at the start of the test; {@link NOW_MS} by default. */
  readonly nowMs?: number;
  readonly enabled?: boolean;
  readonly locale?: "en" | "cs";
  readonly checklistId?: string | null;
  readonly history?: FakeClientOptions["history"];
  /** The patient snapshot the client has; none by default. */
  readonly snapshot?: FakeClientOptions["snapshot"];
  /** The devices of `session:state`; none by default. */
  readonly devices?: FakeClientOptions["devices"];
  /** The window width the media queries answer for; no query matches by default (a phone). */
  readonly width?: number;
}

/** The dock with its event sheet on a fake client. */
export interface RenderedBar {
  readonly fake: FakeClient;
  readonly clock: FakeClock;
  readonly services: AppServices;
  /** Changes whether the panel is joined, as the run screen does when the link drops. */
  readonly setEnabled: (enabled: boolean) => void;
}

/** The services with the media queries answering for a window `width` px wide; none match without a width. */
function servicesAt(services: AppServices, width: number | undefined): AppServices {
  return width === undefined ? services : { ...services, matchMedia: fakeWindow(width).matchMedia };
}

/**
 * Mounts the dock (with the event sheet) on a fake client whose clock is the clock of the
 * services, set to {@link NOW_MS}.
 */
export function renderBar(options: RenderBarOptions = {}): RenderedBar {
  const base = createTestServices({ devices: deviceRegistry });
  base.clock.advanceBy((options.nowMs ?? NOW_MS) - base.clock.now());
  const fake = createFakeInstructorClient({
    clock: base.clock,
    startedAtMs: options.startedAtMs === undefined ? RUN_STARTED_MS : options.startedAtMs,
    checklistId: options.checklistId ?? null,
    ...(options.history === undefined ? {} : { history: options.history }),
    ...(options.snapshot === undefined ? {} : { snapshot: options.snapshot }),
    ...(options.devices === undefined ? {} : { devices: options.devices }),
  });
  const translator = createTranslator({ locale: options.locale ?? "en", catalogues });
  const [enabled, setEnabled] = createSignal(options.enabled ?? true);
  const services = servicesAt(base.services, options.width);
  const App: Component = () => (
    <TranslatorContext.Provider value={translator}>
      <ServicesContext.Provider value={services}>
        <Dock client={fake.client} enabled={enabled()} />
      </ServicesContext.Provider>
    </TranslatorContext.Provider>
  );
  render(() => <App />);
  return { fake, clock: base.clock, services, setEnabled };
}

/** Opens the sheet with the "+ Event" button of the dock (also its long label "+ Record an event"). */
export function openSheet(): HTMLElement {
  const opener = screen.getByRole("button", { name: /^\+ (Event|Record an event)/u });
  opener.focus();
  opener.click();
  return screen.getByRole("dialog", { name: "Record an event" });
}
