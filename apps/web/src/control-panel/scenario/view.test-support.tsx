import { fireEvent, render, screen } from "@solidjs/testing-library";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { FakeClock } from "@openresus/kernel";
import type { ScenarioProgress } from "@openresus/protocol";

import { createTestServices } from "../../device-host/services.test-support.js";
import { deviceRegistry } from "../../devices/registry.js";
import { createReactiveTranslator } from "../../i18n/reactive-translator.js";
import { TranslatorContext } from "../../i18n/translator-context.js";
import { ServicesContext } from "../../services/services-context.js";
import { TEST_DEVICE_INSTANCE_ID } from "../../session/fixtures.test-support.js";
import { NoteDraftMemoryContext, createNoteDraftMemory } from "../checklist/note-drafts.js";
import { createFakeInstructorClient } from "../client/fake-instructor-client.test-support.js";
import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { NavigationGuardContext, createNavigationGuard } from "../shell/navigation-guard.js";
import { RunStrip } from "./RunStrip.js";
import {
  CHECKLIST_ID,
  NOW_MS,
  RUN_STARTED_MS,
  summaryOf,
  viewOf,
} from "./view-fixtures.test-support.js";

import type { NoteDraftMemory } from "../checklist/note-drafts.js";
import type {
  FakeClient,
  FakeClientOptions,
} from "../client/fake-instructor-client.test-support.js";
import type { NavigationGuard } from "../shell/navigation-guard.js";
import type { Accessor } from "solid-js";

/** The device of the tests. */
const DEVICE: Readonly<Record<string, unknown>> = {
  deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
  deviceId: FIXTURE_DEVICE_ID,
  connected: true,
  label: null,
  setupProfileId: null,
};

/** Options of {@link renderView}. */
export interface RenderViewOptions {
  readonly view?: ScenarioProgress;
  /** The wire entries of the log the panel has read. */
  readonly entries?: readonly Readonly<Record<string, unknown>>[];
  readonly nowMs?: number;
  readonly enabled?: boolean;
  readonly locale?: "en" | "cs";
  /** A language that can change while the view is mounted; it wins over `locale`. */
  readonly localeSignal?: Accessor<"en" | "cs">;
  readonly history?: FakeClientOptions["history"];
  readonly startedAtMs?: number | null;
  readonly guard?: NavigationGuard;
  readonly memory?: NoteDraftMemory;
  /**
   * Whether the panel "Tasks" is opened with the button of the strip after the mount (the default);
   * `false` leaves it closed for a test of the button.
   */
  readonly open?: boolean;
}

/** The mounted view with the handles tests use. */
export interface RenderedView {
  readonly fake: FakeClient;
  readonly clock: FakeClock;
  readonly guard: NavigationGuard;
  readonly memory: NoteDraftMemory;
  readonly unmount: () => void;
}

/** The fake client of a view: the scenario, its view and the log. */
function clientOf(options: RenderViewOptions, clock: FakeClock): FakeClient {
  const { entries = [], history, startedAtMs = RUN_STARTED_MS } = options;
  const view = options.view ?? viewOf({ entries });
  const fake = createFakeInstructorClient({
    clock,
    startedAtMs,
    checklistId: CHECKLIST_ID,
    scenario: summaryOf(view),
    scenarioProgress: view,
    devices: [DEVICE],
    ...(history === undefined ? {} : { history }),
  });
  fake.log(...entries);
  return fake;
}

/**
 * Mounts the phase strip on a fake client whose clock is the clock of the services and opens the
 * panel "Tasks" with its button, unless `open` is false (MX-20, MX-21).
 */
export function renderView(options: RenderViewOptions = {}): RenderedView {
  const base = createTestServices({ devices: deviceRegistry });
  base.clock.advanceBy((options.nowMs ?? NOW_MS) - base.clock.now());
  const fake = clientOf(options, base.clock);
  const translator =
    options.localeSignal === undefined
      ? createTranslator({ locale: options.locale ?? "en", catalogues })
      : createReactiveTranslator(options.localeSignal, () => catalogues);
  const guard = options.guard ?? createNavigationGuard();
  const memory = options.memory ?? createNoteDraftMemory();
  const rendered = render(() => (
    <TranslatorContext.Provider value={translator}>
      <ServicesContext.Provider value={base.services}>
        <NavigationGuardContext.Provider value={guard}>
          <NoteDraftMemoryContext.Provider value={memory}>
            <RunStrip client={fake.client} enabled={options.enabled ?? true} />
          </NoteDraftMemoryContext.Provider>
        </NavigationGuardContext.Provider>
      </ServicesContext.Provider>
    </TranslatorContext.Provider>
  ));
  if (options.open !== false) {
    fireEvent.click(screen.getByRole("button", { name: /^(Tasks|Úkoly)/u }));
  }
  return { fake, clock: base.clock, guard, memory, unmount: rendered.unmount };
}
