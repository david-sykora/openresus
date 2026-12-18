import { For, Show, createMemo } from "solid-js";

import type { SweepConfig } from "@openresus/device-sdk/sweep";

import { entryOf } from "../../lookup.js";
import { visibleMarkerX } from "../QrsMarkers.js";
import { QrsMarkerSymbol } from "../symbols/EcgSymbols.js";
import { SCREEN_THEME } from "../theme.js";
import { ECG12_CELLS, ECG12_LEAD_II_CELL, ECG12_MARKER_TOP } from "./ecg12-layout.js";
import { noSignalRuns } from "./ecg12-overlay.js";
import { leadIndexOf } from "./ecg12-sampler.js";
import { createPreviewSource } from "./ecg12-source.js";
import { ecg12SweepConfigOf } from "./ecg12-sweep.js";
import { NoSignalLine } from "./Ecg12NoSignal.js";

import type { ScreenModel } from "../screen-model.js";
import type { Ecg12Cell } from "./ecg12-layout.js";
import type { PreviewMarks } from "./ecg12-source.js";
import type { Accessor, Component } from "solid-js";

/**
 * How far back the markers of the preview are looked up, in ms: more than the 9.1 s a trace stays
 * on the sweep (the erase gap removes it), less than the 10 s window that is frozen from the history.
 */
const MARKS_LOOKBACK_MS = 9500;

/** Nothing is sampled for the sweeps that only place the overlay. */
const NO_SAMPLES = (): readonly number[] => [];

/** What {@link overlaySweepOf} reads. */
interface OverlaySweepProps {
  readonly model: ScreenModel;
  readonly cell: Ecg12Cell;
}

/** The sweep of a cell as the overlay needs it: where the write point stands and how far the erase gap has cleaned (the samples are not read). */
function overlaySweepOf(props: OverlaySweepProps): Accessor<SweepConfig> {
  return createMemo(() =>
    ecg12SweepConfigOf(
      props.cell,
      {
        previewStartMs: props.model.ecg12().previewStartMs ?? 0,
        gain: props.model.ecg12().gain,
        palette: props.model.palette(),
      },
      NO_SAMPLES,
    ),
  );
}

/** Props of {@link Ecg12PreviewOverlay}. */
export interface Ecg12PreviewOverlayProps {
  readonly model: ScreenModel;
}

/** Props of {@link CellNoSignal}. */
interface CellNoSignalProps {
  readonly model: ScreenModel;
  readonly cell: Ecg12Cell;
  readonly marks: PreviewMarks;
}

/** The no-signal line of one cell on the sweep: the stretches before the history and with the lead off (C3-L12-019, OQ-847). */
const CellNoSignal: Component<CellNoSignalProps> = (props) => {
  const sweep = overlaySweepOf(props);
  const runs = createMemo(() =>
    noSignalRuns(
      sweep(),
      props.marks.noSignal.at(leadIndexOf(props.cell.lead)) ?? [],
      props.model.nowMs(),
    ),
  );
  return (
    <NoSignalLine
      cell={props.cell}
      palette={props.model.palette()}
      cover={runs().cover}
      dots={runs().dots}
    />
  );
};

/** Props of {@link PreviewMarkers}. */
interface PreviewMarkersProps extends OverlaySweepProps {
  readonly marks: PreviewMarks;
}

/** The QRS markers of the preview, under lead II and written with the trace (C3-L12-013, OQ-841). */
const PreviewMarkers: Component<PreviewMarkersProps> = (props) => {
  const sweep = overlaySweepOf(props);
  const columns = createMemo(() => {
    const leadTwo = props.marks.noSignal.at(leadIndexOf("II")) ?? [];
    return props.marks.centres
      .filter((centre) => !leadTwo.some((p) => centre >= p.fromMs && centre < p.toMs))
      .flatMap((centre) => visibleMarkerX(sweep(), props.model.nowMs(), centre) ?? []);
  });
  return (
    <g data-testid="ecg12-qrs-markers">
      <For each={columns()}>
        {(x) => (
          <g data-testid="ecg12-qrs-marker">
            <QrsMarkerSymbol
              x={0}
              y={ECG12_LEAD_II_CELL.rect.y + ECG12_MARKER_TOP}
              centreX={Math.floor(x) + 0.5}
              colour={entryOf(SCREEN_THEME, props.model.palette()).ecg}
            />
          </g>
        )}
      </For>
    </g>
  );
};

/**
 * What the preview draws over the sweeps of the cells (C3-L12-013, C3-L12-019): the no-signal line
 * of the cells whose lead has no signal and the QRS triangles under lead II. Both are functions of
 * the clock and of the signal history, as the QRS markers of the monitoring view are.
 */
export const Ecg12PreviewOverlay: Component<Ecg12PreviewOverlayProps> = (props) => {
  const source = createPreviewSource({
    history: () => props.model.ecg12Sources.history(),
    coveredFromMs: () => props.model.ecg12Sources.coveredFromMs(),
  });
  const marks = createMemo(() => {
    const now = props.model.nowMs();
    return source.marks(now - MARKS_LOOKBACK_MS, now);
  });
  return (
    <g data-testid="ecg12-preview-overlay">
      <For each={ECG12_CELLS}>
        {(cell) => <CellNoSignal model={props.model} cell={cell} marks={marks()} />}
      </For>
      <Show when={props.model.view().setup.ecg.qrsMarker}>
        <PreviewMarkers model={props.model} cell={ECG12_LEAD_II_CELL} marks={marks()} />
      </Show>
    </g>
  );
};
