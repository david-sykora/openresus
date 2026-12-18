import { render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { PatientSnapshot } from "@openresus/protocol";

import { startMachine } from "../machine/harness.test-support.js";
import { Screen } from "./Screen.js";

import type { Harness, HarnessOptions } from "../machine/harness.test-support.js";

/** What a screen test chooses. */
export interface ScreenOptions extends HarnessOptions {
  readonly patient?: PatientSnapshot;
  readonly locale?: string;
}

/** A rendered screen over a running machine on a fake clock. */
export interface ScreenFixture {
  readonly harness: Harness;
  readonly view: ReturnType<typeof render>;
  /** Reads the clock and the machine again, as the tick of the runtime does. */
  readonly refresh: () => void;
  /** Replaces the patient snapshot. */
  readonly setPatient: (patient: PatientSnapshot | undefined) => void;
  /** The element with this test ID. */
  readonly byId: (id: string) => HTMLElement;
  /** The text of the SVG as one string. */
  readonly text: () => string;
}

/**
 * Renders the screen over a machine that has just started (off).
 *
 * @param options - The machine, patient, language and the optional inputs.
 * @returns The screen and what a test needs to drive it.
 */
export function renderScreen(options: ScreenOptions = {}): ScreenFixture {
  const harness = startMachine(options);
  const [snapshot, setSnapshot] = createSignal(harness.actor.getSnapshot());
  const [patient, setPatient] = createSignal<PatientSnapshot | undefined>(options.patient);
  const [nowMs, setNowMs] = createSignal(harness.clock.now());
  const [wallEpochMs, setWallEpochMs] = createSignal(harness.wallClock.nowEpochMs());
  harness.actor.subscribe((next) => {
    setSnapshot(next);
  });
  const view = render(() => (
    <Screen
      snapshot={snapshot}
      patient={patient}
      nowMs={nowMs}
      wallEpochMs={wallEpochMs}
      i18n={createTranslator({ locale: options.locale ?? "en", catalogues })}
    />
  ));
  return {
    harness,
    view,
    refresh: (): void => {
      setSnapshot(harness.actor.getSnapshot());
      setNowMs(harness.clock.now());
      setWallEpochMs(harness.wallClock.nowEpochMs());
    },
    setPatient,
    byId: (id: string): HTMLElement => view.getByTestId(id),
    text: () => view.container.textContent,
  };
}
