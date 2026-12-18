import { render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";

import type { SignalHistory } from "@openresus/device-sdk/twelve-lead";
import { catalogues, createTranslator } from "@openresus/i18n";
import { DeviceInstanceIdSchema } from "@openresus/protocol";
import type { PatientSnapshot } from "@openresus/protocol";

import { startMachine } from "../machine/harness.test-support.js";
import {
  createDeviceHistory,
  machineFactsOf,
  startTwelveLeadRecords,
} from "../twelve-lead/index.js";
import { ManualScheduler } from "./canvas.test-support.js";
import { Screen } from "./Screen.js";

import type { HarnessOptions, Harness } from "../machine/harness.test-support.js";
import type { DeviceHistory, FrozenWindow, TwelveLeadAcquisition } from "../twelve-lead/index.js";
import type { Accessor } from "solid-js";

/**
 * The markup of an element as text, for tests that compare what two renders drew.
 *
 * @param element - The element.
 * @returns Its serialised markup.
 */
export function markupOf(element: Element): string {
  return new XMLSerializer().serializeToString(element);
}

/** The id of the device instance of the screen tests. */
const DEVICE_INSTANCE_ID = DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174077");

/** A rendered screen over a running machine on a fake clock. */
export interface ScreenFixture {
  readonly harness: Harness;
  /** The signal history of the device, fed from the patient the machine sees. */
  readonly history: DeviceHistory;
  /** The window `Start` of the diagnostic ECG saved, as the runtime keeps it. */
  readonly ecg12Window: Accessor<FrozenWindow | undefined>;
  readonly view: ReturnType<typeof render>;
  readonly scheduler: ManualScheduler;
  /** Reads the clock again, as the tick of the runtime does. */
  readonly refresh: () => void;
  /** The `<text>` elements of the screen in document order. */
  readonly texts: () => readonly SVGTextElement[];
  /** The `<text>` element with exactly this content. */
  readonly textOf: (content: string) => SVGTextElement;
  /** The element with this test ID inside the screen. */
  readonly byId: (id: string) => Element;
}

/** What a screen test chooses. */
export interface ScreenOptions extends HarnessOptions {
  readonly locale?: string;
  /** What the screen reads the history through; a test passes an observer that delegates to the real history. */
  readonly historyView?: (history: SignalHistory) => SignalHistory;
}

/** What {@link wireDevice} makes. */
interface WiredDevice {
  readonly history: DeviceHistory;
  readonly records: TwelveLeadAcquisition;
}

/** The signal history and the 12-lead records the runtime of the device wires to the machine, as the screen tests need them. */
function wireDevice(
  harness: Harness,
  setSnapshot: (snapshot: ReturnType<Harness["actor"]["getSnapshot"]>) => void,
): WiredDevice {
  const history = createDeviceHistory();
  const records = startTwelveLeadRecords({
    actor: harness.actor,
    context: { deviceInstanceId: DEVICE_INSTANCE_ID, sendAction: () => undefined },
    history,
    wallClock: harness.wallClock,
  });
  let seen: PatientSnapshot | undefined;
  harness.actor.subscribe((next) => {
    setSnapshot(next);
    const { patient } = next.context;
    if (patient !== undefined && patient !== seen) {
      seen = patient;
      history.applyPatient(harness.clock.now(), patient);
    }
    history.applyMachine(harness.clock.now(), machineFactsOf(next.context));
  });
  return { history, records };
}

/**
 * Renders the screen over a machine that has just started (off).
 *
 * @param options - The machine options and the language.
 * @returns The screen and what a test needs to drive and read it.
 */
export function renderScreen(options: ScreenOptions = {}): ScreenFixture {
  const harness = startMachine(options);
  const [snapshot, setSnapshot] = createSignal(harness.actor.getSnapshot());
  const [tick, setTick] = createSignal(harness.clock.now());
  const scheduler = new ManualScheduler();
  const { history, records } = wireDevice(harness, setSnapshot);
  // One translator for the whole screen: a prop written as `i18n={createTranslator(...)}` is a getter that
  // Solid calls on every read, so every text of the screen would build a translator and flatten the catalogue again.
  const i18n = createTranslator({ locale: options.locale ?? "en", catalogues });
  const view = render(() => (
    <Screen
      snapshot={snapshot}
      tick={tick}
      signalHistory={() => options.historyView?.(history.history) ?? history.history}
      historyCoveredFromMs={history.coveredFromMs}
      ecg12Window={records.window}
      i18n={i18n}
      clock={harness.clock}
      scheduler={scheduler}
    />
  ));
  const texts = (): readonly SVGTextElement[] => [
    ...view.container.querySelectorAll<SVGTextElement>("text"),
  ];
  return {
    harness,
    history,
    ecg12Window: records.window,
    view,
    scheduler,
    refresh: (): void => {
      setTick(harness.clock.now());
    },
    texts,
    textOf: (content): SVGTextElement => {
      const found = texts().find((element) => element.textContent === content);
      if (found === undefined) {
        throw new Error(`No text "${content}" on the screen`);
      }
      return found;
    },
    byId: (id): Element => {
      const found = view.container.querySelector(`[data-testid="${id}"]`);
      if (found === null) {
        throw new Error(`No element ${id} on the screen`);
      }
      return found;
    },
  };
}
