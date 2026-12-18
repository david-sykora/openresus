import { createMemo } from "solid-js";

import type { Translator } from "@openresus/i18n";
import type { PatientSnapshot } from "@openresus/protocol";

import { selectDisplayMode, selectMonitoring, selectNibp, selectScreen } from "../machine/index.js";
import { paletteOf } from "./theme.js";
import { deriveVitalAreas, stackAreas } from "./vital-areas.js";

import type { MachineSnapshot, MonitoringView, ScreenId } from "../machine/index.js";
import type { ScreenPalette } from "./theme.js";
import type { PlacedArea } from "./vital-areas.js";
import type { Accessor } from "solid-js";

/**
 * What the screen is drawn from (L15-SCR-063): the machine snapshot, the
 * patient snapshot and the time. Nothing else is read, so the same inputs give
 * the same pixels.
 */
export interface ScreenSources {
  readonly snapshot: Accessor<MachineSnapshot>;
  readonly patient: Accessor<PatientSnapshot | undefined>;
  /** Session clock time in milliseconds. */
  readonly nowMs: Accessor<number>;
  /** Wall clock time in milliseconds since the epoch, for the real-time clock. */
  readonly wallEpochMs: Accessor<number>;
  readonly i18n: Translator;
}

/** The sources and what the components derive from them once. */
export interface ScreenModel extends ScreenSources {
  readonly palette: Accessor<ScreenPalette>;
  /** The screen of the catalogue; `undefined` while the device is off. */
  readonly screenId: Accessor<ScreenId | undefined>;
  /** What the ecg, spo2 and co2 regions say. */
  readonly monitoring: Accessor<MonitoringView>;
  /** The visible vital areas and their places (L15-SCR-087). */
  readonly areas: Accessor<readonly PlacedArea[]>;
}

/**
 * Derives the palette, the screen and the vital areas from the sources. Call it
 * inside a Solid root.
 *
 * @param sources - The machine snapshot, the patient and the time.
 * @returns The model the screen components read.
 */
export function createScreenModel(sources: ScreenSources): ScreenModel {
  const palette = createMemo(() => paletteOf(selectDisplayMode(sources.snapshot())));
  const screenId = createMemo(() => selectScreen(sources.snapshot()));
  const spo2Ready = createMemo(() => {
    const readyAt = sources.snapshot().context.modules.spo2AtMs;
    return readyAt !== undefined && sources.nowMs() >= readyAt;
  });
  const monitoring = createMemo(() => selectMonitoring(sources.snapshot()));
  const areas = createMemo(() => {
    const { setup, settings } = sources.snapshot().context;
    return stackAreas(
      deriveVitalAreas({
        patient: sources.patient(),
        setup,
        settings,
        spo2Ready: spo2Ready(),
        monitoring: monitoring(),
        nowMs: sources.nowMs(),
        nibp: selectNibp(sources.snapshot(), sources.nowMs()),
      }),
    );
  });
  return { ...sources, palette, screenId, monitoring, areas };
}
