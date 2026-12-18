import { For, createMemo, untrack } from "solid-js";

import { SweepCanvas } from "@openresus/device-sdk/sweep";
import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { TwelveLeadSignal } from "@openresus/device-sdk/twelve-lead";
import type { Clock } from "@openresus/kernel";

import { freezeWindow } from "../twelve-lead/acquisition.js";
import { TRACE_LINE_PX } from "./sweep.js";
import { SCREEN_THEME } from "./theme.js";
import { frozenTracesOf } from "./twelve-lead-frozen.js";
import { LEAD_I_CELL, TRACE_CELLS } from "./twelve-lead-layout.js";
import { createLeadSource } from "./twelve-lead-source.js";
import { cellSweepConfigOf, createLeadSampler } from "./twelve-lead-sweep.js";

import type { TwelveLeadSources } from "../twelve-lead/twelve-lead-sources.js";
import type { TwelveLeadScreenView } from "../twelve-lead/twelve-lead-view.js";
import type { FrozenTrace } from "./twelve-lead-frozen.js";
import type { TraceCell } from "./twelve-lead-layout.js";
import type { Component } from "solid-js";

/** The signal and the start of the window that the still traces draw, for the state of the view (B8-L12-015, B8-L12-017). */
interface StillWindow {
  readonly signal: TwelveLeadSignal;
  readonly windowStartMs: number;
}

/**
 * The window the still traces show: the one of the running analysis, frozen from the history, or the
 * record the report state shows; `undefined` for a state without still traces or a window that
 * cannot be drawn.
 */
function stillWindowOf(
  view: TwelveLeadScreenView,
  sources: TwelveLeadSources,
): StillWindow | undefined {
  if (view.phase === "analysing" && view.analysis !== undefined) {
    return freezeWindow(sources, view.analysis.windowStartMs);
  }
  const record =
    view.phase === "report"
      ? sources.records().find((entry) => entry.id === view.shownRecordId)
      : undefined;
  return record === undefined
    ? undefined
    : { signal: record.signal, windowStartMs: record.windowStartMs };
}

/** Props of {@link StillTraces}. */
export interface StillTracesProps {
  readonly view: TwelveLeadScreenView;
  readonly sources: TwelveLeadSources;
}

/**
 * The traces that stand still (B8-L12-015, B8-L12-017): during the analysis every trace but lead
 * `I` as the window ended at the press, in the report state the 10 s of the record, each in the
 * layout of the grid with the colour `ecg`.
 */
export const StillTraces: Component<StillTracesProps> = (props) => {
  const traces = createMemo((): readonly FrozenTrace[] => {
    const window = stillWindowOf(props.view, props.sources);
    return window === undefined
      ? []
      : frozenTracesOf(
          window.signal,
          window.windowStartMs,
          props.view.phase === "analysing" ? LEAD_I_CELL : undefined,
        );
  });
  return (
    <g data-testid="twelve-lead-still" data-phase={props.view.phase}>
      <For each={traces()}>
        {(trace) => (
          <polyline
            data-testid="twelve-lead-trace"
            data-lead={trace.cell.lead}
            data-kind={trace.cell.kind}
            points={trace.points}
            fill="none"
            stroke={SCREEN_THEME.ecg}
            stroke-width={TRACE_LINE_PX}
            stroke-linejoin="round"
          />
        )}
      </For>
    </g>
  );
};

/** Props of {@link LiveTraces}. */
export interface LiveTracesProps {
  readonly view: TwelveLeadScreenView;
  readonly sources: TwelveLeadSources;
  /** The injected session clock; the frames draw for its time (B8-SCR-005). */
  readonly clock: Clock;
  readonly scheduler?: FrameScheduler;
}

/** The cells that sweep: all fifteen in the real-time state, lead `I` alone during the analysis (B8-L12-015). */
function liveCellsOf(view: TwelveLeadScreenView): readonly TraceCell[] {
  if (view.phase === "realTime") {
    return TRACE_CELLS;
  }
  return view.phase === "analysing" ? [LEAD_I_CELL] : [];
}

/** Whether two lists hold the same cells: a new list of the same cells must not restart a sweep. */
function sameCells(left: readonly TraceCell[], right: readonly TraceCell[]): boolean {
  return left.length === right.length && left.every((cell, index) => cell === right.at(index));
}

/**
 * The live traces (B8-L12-008, B8-L12-010): one SDK sweep per cell, all from the same shared
 * re-sample of the signal history, started at the opening of the view or the return to the real-time
 * state. Nothing but the restart gives a canvas a new sweep.
 */
export const LiveTraces: Component<LiveTracesProps> = (props) => {
  const source = untrack(() => createLeadSource(props.sources));
  const origin = createMemo(() => props.view.originMs);
  const cells = createMemo(() => liveCellsOf(props.view), [], { equals: sameCells });
  return (
    <For each={cells()}>
      {(cell) => {
        const sample = createLeadSampler(source, cell.lead);
        const config = createMemo(() =>
          cellSweepConfigOf(cell, SCREEN_THEME.ecg, origin(), sample),
        );
        return (
          <SweepCanvas
            config={config()}
            clock={props.clock}
            {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
          />
        );
      }}
    </For>
  );
};
