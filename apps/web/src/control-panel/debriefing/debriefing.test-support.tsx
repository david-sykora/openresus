import { render } from "@solidjs/testing-library";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { Translator } from "@openresus/i18n";
import type { FakeClock } from "@openresus/kernel";
import type { SessionScenario } from "@openresus/protocol";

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
import { DebriefingTab } from "./DebriefingTab.js";

import type {
  FakeClient,
  FakeClientOptions,
  FakeImports,
} from "../client/fake-instructor-client.test-support.js";
import type { NavigationGuard } from "../shell/navigation-guard.js";
import type { ViewDensity } from "../shell/view-density.js";
import type { Accessor } from "solid-js";

/** The run started at this session time. */
export const RUN_STARTED_MS = 40_000;

/** The session time a test starts at: one minute of run time has passed. */
export const NOW_MS = 100_000;

/** The device of the tests. */
export const DEVICE: Readonly<Record<string, unknown>> = {
  deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
  deviceId: FIXTURE_DEVICE_ID,
  connected: true,
  label: null,
  setupProfileId: null,
};

/** Options of {@link renderDebriefing}. */
export interface RenderDebriefingOptions {
  readonly startedAtMs?: number | null;
  readonly nowMs?: number;
  readonly enabled?: boolean;
  readonly density?: ViewDensity;
  readonly locale?: "en" | "cs";
  /** A language that can change while the tab is mounted; it wins over `locale`. */
  readonly localeSignal?: Accessor<"en" | "cs">;
  /** The checklist of the session; none unless set (a session without a scenario). */
  readonly checklistId?: string | null;
  readonly history?: FakeClientOptions["history"];
  readonly guard?: NavigationGuard;
  /** The run ended at this session time. */
  readonly endedAtMs?: number;
  /** `session:state.scenario`; none by default (a session before the scenarios). */
  readonly scenario?: SessionScenario | null;
  /** The scenarios the training imported from a file (SI-67); none by default. */
  readonly imports?: FakeImports;
}

/** Counts the taps on "Edit in the scenario". */
export interface EvaluationCounter {
  count: number;
}

/** The mounted tab with the handles tests use. */
export interface RenderedDebriefing {
  readonly fake: FakeClient;
  readonly clock: FakeClock;
  readonly guard: NavigationGuard;
  /** Called by "Edit in the scenario". */
  readonly shownEvaluation: EvaluationCounter;
  readonly unmount: () => void;
}

/** The translator of a test: fixed in a language, or following a signal the test moves. */
function translatorOf(options: RenderDebriefingOptions): Translator {
  return options.localeSignal === undefined
    ? createTranslator({ locale: options.locale ?? "en", catalogues })
    : createReactiveTranslator(options.localeSignal, () => catalogues);
}

/** Mounts the debriefing on a fake client whose clock is the clock of the services. */
export function renderDebriefing(options: RenderDebriefingOptions = {}): RenderedDebriefing {
  const base = createTestServices({ devices: deviceRegistry });
  base.clock.advanceBy((options.nowMs ?? NOW_MS) - base.clock.now());
  const fake = createFakeInstructorClient({
    clock: base.clock,
    startedAtMs: options.startedAtMs === undefined ? RUN_STARTED_MS : options.startedAtMs,
    checklistId: options.checklistId ?? null,
    devices: [DEVICE],
    ...(options.scenario === undefined ? {} : { scenario: options.scenario }),
    ...(options.history === undefined ? {} : { history: options.history }),
    ...(options.imports === undefined ? {} : { imports: options.imports }),
  });
  if (options.endedAtMs !== undefined) {
    fake.endRun(options.endedAtMs);
  }
  const translator = translatorOf(options);
  const guard = options.guard ?? createNavigationGuard();
  const shownEvaluation: EvaluationCounter = { count: 0 };
  const rendered = render(() => (
    <TranslatorContext.Provider value={translator}>
      <ServicesContext.Provider value={base.services}>
        <NavigationGuardContext.Provider value={guard}>
          <NoteDraftMemoryContext.Provider value={createNoteDraftMemory()}>
            <DebriefingTab
              client={fake.client}
              rhythms={[]}
              presets={[]}
              density={options.density ?? "full"}
              enabled={options.enabled ?? true}
              onShowScenario={() => {
                shownEvaluation.count += 1;
              }}
            />
          </NoteDraftMemoryContext.Provider>
        </NavigationGuardContext.Provider>
      </ServicesContext.Provider>
    </TranslatorContext.Provider>
  ));
  return { fake, clock: base.clock, guard, shownEvaluation, unmount: rendered.unmount };
}

/** An entry of the log written by the instructor or the server. */
export function logged(
  seq: number,
  type: string,
  payload: Readonly<Record<string, unknown>>,
  at: number,
): Readonly<Record<string, unknown>> {
  return { seq, sessionTimeMs: at, source: "instructor", type, payload };
}

/** A `recordEvent` entry of the log. */
export function recorded(
  seq: number,
  payload: Readonly<Record<string, unknown>>,
  at: number,
): Readonly<Record<string, unknown>> {
  return logged(seq, "recordEvent", payload, at);
}

/** A shock the device delivered (an automatic entry). */
export function shock(seq: number, at: number, energyJ = 200): Readonly<Record<string, unknown>> {
  return {
    seq,
    sessionTimeMs: at,
    source: "device",
    deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
    type: "defibrillate",
    payload: { energyJ, synchronized: false, shockNumber: seq, at },
  };
}

/** An action of the device of the tests; `at` is the time the device states. */
export function deviceAction(
  seq: number,
  type: string,
  payload: Readonly<Record<string, unknown>>,
  at: number,
): Readonly<Record<string, unknown>> {
  return {
    seq,
    sessionTimeMs: at,
    source: "device",
    deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
    type,
    payload: { ...payload, at },
  };
}

/** A mark on a criterion. */
export function marked(
  seq: number,
  criterionId: string,
  mark: string,
  at: number,
): Readonly<Record<string, unknown>> {
  return logged(seq, "markCriterion", { criterionId, mark }, at);
}
