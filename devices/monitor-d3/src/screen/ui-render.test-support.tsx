import { render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";

import { brightnessOf, paletteOf } from "../machine/index.js";
import { ManualScheduler } from "./canvas.test-support.js";
import { Screen } from "./Screen.js";
import { htmlByTestId, translator } from "./screen.test-support.js";

import type { MachineSnapshot, MonitorD3Event } from "../machine/index.js";
import type { MachineRig } from "../machine/machine-rig.test-support.js";

/** A rendered screen that follows a rig: `send` and `advance` move the machine and the clock reading. */
export interface RenderedScreen {
  readonly root: HTMLElement;
  readonly rig: MachineRig;
  readonly send: (event: MonitorD3Event) => void;
  readonly advance: (ms: number) => void;
  /** Reads the rig again after the test changed it directly. */
  readonly refresh: () => void;
}

/**
 * Renders the main screen of a running rig in a language; every change of the rig reaches the
 * screen through `send`, `advance` or `refresh`. The panel and dialog come from the machine state.
 *
 * @param rig - A running rig.
 * @param language - The screen language.
 * @returns The rendered screen.
 */
export function renderRig(rig: MachineRig, language: "en" | "cs" | "uk" = "en"): RenderedScreen {
  const [snapshot, setSnapshot] = createSignal<MachineSnapshot>(rig.snapshot());
  const [tick, setTick] = createSignal(rig.clock.now());
  const refresh = (): void => {
    setSnapshot(rig.snapshot());
    setTick(rig.clock.now());
  };
  const container = render(() => (
    <Screen
      view="main"
      powerState="on"
      powered
      palette={paletteOf(snapshot())}
      brightness={brightnessOf(snapshot())}
      countdown={10}
      i18n={translator(language)}
      main={{ snapshot, tick, clock: rig.clock, scheduler: new ManualScheduler() }}
    />
  )).container;
  return {
    root: htmlByTestId(container, "monitor-d3-screen"),
    rig,
    refresh,
    send: (event): void => {
      rig.send(event);
      refresh();
    },
    advance: (ms): void => {
      rig.advance(ms);
      refresh();
    },
  };
}
