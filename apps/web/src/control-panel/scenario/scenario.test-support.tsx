import { render, screen } from "@solidjs/testing-library";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { FakeClock } from "@openresus/kernel";
import { ScenarioProgressSchema } from "@openresus/protocol";
import type { ScenarioProgress, SessionScenario } from "@openresus/protocol";

import { createTestServices } from "../../device-host/services.test-support.js";
import { deviceRegistry } from "../../devices/registry.js";
import { TranslatorContext } from "../../i18n/translator-context.js";
import { ServicesContext } from "../../services/services-context.js";
import { createFakeInstructorClient } from "../client/fake-instructor-client.test-support.js";

import type {
  FakeClient,
  FakeClientOptions,
} from "../client/fake-instructor-client.test-support.js";
import type { JSX } from "solid-js";

/** The session time a test starts at. */
export const NOW_MS = 100_000;

/** The scenario time of the fixture view when it was sent: 1 minute 40 seconds. */
export const SCENARIO_MS = 100_000;

/** A task of the fixture view. */
export function taskOf(
  id: string,
  label: string,
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return { id, label, state: "notDone", late: false, auto: false, atMs: null, ...overrides };
}

/** A transition of the fixture view. */
export function transitionOf(
  index: number,
  toTitle: string,
  source: string,
  label: string,
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    index,
    toPhaseId: toTitle.toLowerCase().replace(/[^a-z]+/gu, "-"),
    toTitle,
    source,
    label,
    deterioration: false,
    holds: false,
    suppressed: false,
    proposed: false,
    ...overrides,
  };
}

/** The phases of the fixture view: the second of four is current, the fourth is a branch. */
function phasesOf(): Record<string, unknown>[] {
  return [
    ["vf-first-cycle", "VF – 1. cyklus", "past", false],
    ["vf-second-cycle", "VF – 2. cyklus", "current", false],
    ["rosc", "ROSC", "future", false],
    ["asystole", "Asystolie", "future", true],
  ].map(([id, title, state, deterioration], index) => ({
    id,
    title,
    index,
    state,
    deterioration,
    taskCount: 3,
    metCount: index === 0 ? 3 : 0,
  }));
}

/**
 * A `scenario:progress` view in the second of four phases, 1 minute 40 seconds into the scenario.
 * `current` and the other fields can be replaced; the result is parsed with the protocol schema, so
 * a fixture that the wire would refuse fails here.
 */
export function progressOf(overrides: Readonly<Record<string, unknown>> = {}): ScenarioProgress {
  return ScenarioProgressSchema.parse({
    scenarioId: "als-adult",
    title: "ALS dospělý",
    clockName: "od kolapsu",
    scenarioMs: SCENARIO_MS,
    status: "running",
    mode: "auto",
    overridden: false,
    phases: phasesOf(),
    current: {
      id: "vf-second-cycle",
      title: "VF – 2. cyklus",
      description:
        "Po prvním výboji se pokračuje ve stlačování hrudníku. Pacient je stále ve fibrilaci komor.",
      enteredMs: 60_000,
      inPhaseMs: 40_000,
      isEnd: false,
      deterioration: false,
      tasks: [
        taskOf("continue-cpr", "Pokračovat ve stlačování hrudníku"),
        taskOf("adrenaline", "Adrenalin 1 mg", { note: "po podání zvyšte TK ručně" }),
        taskOf("second-shock", "Druhý výboj", { auto: true }),
      ],
      transitions: [
        transitionOf(0, "VF – 3. cyklus", "monitor", "Výboj ≥ 150 J"),
        transitionOf(1, "Asystolie", "time", "Bez výboje 5 minut", {
          deterioration: true,
          countdownMs: 120_000,
          progress: 0.4,
        }),
        transitionOf(2, "ROSC", "instructor", "Obnovení oběhu"),
      ],
    },
    pending: null,
    proposal: null,
    extraCategories: [
      {
        id: "communication",
        title: "Komunikace",
        tasks: [taskOf("closed-loop", "Uzavřená smyčka"), taskOf("roles", "Rozdělení rolí")],
      },
    ],
    summary: { met: 3, total: 12, late: 0 },
    endText: null,
    ...overrides,
  });
}

/** `session:state.scenario` that goes with {@link progressOf}. */
export const SUMMARY: SessionScenario = {
  scenarioId: ScenarioProgressSchema.shape.scenarioId.parse("als-adult"),
  phaseId: ScenarioProgressSchema.shape.current.shape.id.parse("vf-second-cycle"),
  phaseIndex: 1,
  phaseCount: 4,
  mode: "auto",
  ended: false,
  overridden: false,
};

/** Options of {@link renderWithClient}. */
export interface RenderOptions {
  readonly locale?: "en" | "cs";
  /** Session time the view was sent at (and the test starts at); the run started `SCENARIO_MS` before. */
  readonly nowMs?: number;
  readonly client?: Partial<FakeClientOptions>;
}

/** The mounted component with the handles tests use. */
export interface Rendered {
  readonly fake: FakeClient;
  readonly clock: FakeClock;
  readonly unmount: () => void;
}

/**
 * Mounts a component on a fake client in the scenario fixture: the run started 100 s before now,
 * the session has the scenario of {@link SUMMARY} and the view of {@link progressOf}.
 *
 * @param ui - Builds the component from the fake client.
 * @param options - The locale, the time and fake client options.
 */
export function renderWithClient(
  ui: (fake: FakeClient) => JSX.Element,
  options: RenderOptions = {},
): Rendered {
  const base = createTestServices({ devices: deviceRegistry });
  const nowMs = options.nowMs ?? NOW_MS;
  base.clock.advanceBy(nowMs - base.clock.now());
  const fake = createFakeInstructorClient({
    clock: base.clock,
    startedAtMs: nowMs - SCENARIO_MS,
    scenario: SUMMARY,
    scenarioProgress: progressOf(),
    ...options.client,
  });
  const translator = createTranslator({ locale: options.locale ?? "en", catalogues });
  const rendered = render(() => (
    <TranslatorContext.Provider value={translator}>
      <ServicesContext.Provider value={base.services}>{ui(fake)}</ServicesContext.Provider>
    </TranslatorContext.Provider>
  ));
  return { fake, clock: base.clock, unmount: rendered.unmount };
}

/** The parent of an element; a test fails when it has none. */
export function parentOf(element: HTMLElement): HTMLElement {
  const parent = element.parentElement;
  if (parent === null) {
    throw new Error("The element has no parent");
  }
  return parent;
}

/** Whether the button with this name is greyed. */
export function isDisabled(name: string | RegExp): boolean {
  return screen.getByRole<HTMLButtonElement>("button", { name }).disabled;
}
