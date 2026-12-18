import { For, Show, createSignal, onCleanup } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Card } from "../../ui/Card.js";
import { formatRunTime } from "../shell/format-run-time.js";
import {
  AXIS_HEIGHT,
  BAR_HEIGHT,
  LANE_HEIGHT,
  TOP_MARGIN,
  laneTop,
  lanesHeight,
  lanesOf,
} from "./lane-layout.js";
import { OverrideTicks, PhaseLane } from "./PhaseLane.js";
import styles from "./timeline-card.module.css";
import { axisLabel } from "./timeline-model.js";
import { CHAR_WIDTH, scaleOf } from "./timeline-scale.js";

import type { LaneKey } from "./lane-layout.js";
import type { TimelineMark, TimelineModel, TimelineSpan } from "./timeline-model.js";
import type { Scale } from "./timeline-scale.js";
import type { Component } from "solid-js";

/** Props of {@link TimelineCard}. */
export interface TimelineCardProps {
  /** The lanes; `undefined` before the run started. */
  readonly model: TimelineModel | undefined;
  /** The line under the lanes about the course of the scenario (DB-01); none without a scenario. */
  readonly course?: string | undefined;
}

/** The distance between the labelled minutes of the axis, so that the labels do not touch. */
function labelEvery(minutes: number): number {
  return minutes > 20 ? 5 : minutes > 10 ? 2 : 1;
}

interface SpanBarsProps {
  readonly spans: readonly TimelineSpan[];
  readonly scale: Scale;
}

const SpanBars: Component<SpanBarsProps> = (props) => (
  <For each={props.spans}>
    {(span) => (
      <rect
        class={styles["cprBar"]}
        x={props.scale.x(span.startMs)}
        y={(LANE_HEIGHT - BAR_HEIGHT) / 2}
        width={Math.max(2, props.scale.x(span.endMs) - props.scale.x(span.startMs))}
        height={BAR_HEIGHT}
        rx={4}
      >
        <title>{`${formatRunTime(span.startMs)} – ${formatRunTime(span.endMs)}`}</title>
      </rect>
    )}
  </For>
);

interface MarksProps {
  readonly marks: readonly TimelineMark[];
  readonly scale: Scale;
}

const Shocks: Component<MarksProps> = (props) => (
  <For each={props.marks}>
    {(mark) => (
      <g transform={`translate(${String(props.scale.x(mark.atMs))} 6)`}>
        <path class={styles["bolt"]} d="M2 0 L8 0 L4 9 L9 9 L0 22 L2 12 L-3 12 Z" />
        <text class={styles["markText"]} x={11} y={19}>
          {formatRunTime(mark.atMs)}
        </text>
      </g>
    )}
  </For>
);

const Drugs: Component<MarksProps> = (props) => (
  <For each={props.marks}>
    {(mark, index) => (
      <g>
        <circle
          class={styles["dot"]}
          cx={props.scale.x(mark.atMs)}
          cy={index() % 2 === 0 ? 10 : 24}
          r={5}
        />
        <text
          class={styles["markText"]}
          x={props.scale.x(mark.atMs) + 9}
          y={index() % 2 === 0 ? 14 : 28}
        >
          {mark.name}
        </text>
      </g>
    )}
  </For>
);

/** Props of the parts that need only the scale. */
interface ScaleProps {
  readonly scale: Scale;
}

/** Props of the parts that stand on the lanes: the scale and the lanes shown. */
interface LanesProps extends ScaleProps {
  readonly lanes: readonly LaneKey[];
}

/** Props of the line of ROSC. */
interface RoscProps extends LanesProps {
  readonly atMs: number;
}

/** Props of the drawing. */
interface ModelProps {
  readonly model: TimelineModel;
}

/** Props of the parts of the drawing. */
interface PartProps {
  readonly model: TimelineModel;
  readonly scale: Scale;
}

/** The lane labels and the line under each lane. */
const LaneFrames: Component<LanesProps> = (props) => {
  const { t } = useTranslator();
  return (
    <For each={props.lanes}>
      {(key) => (
        <>
          <line
            class={styles["laneLine"]}
            x1={0}
            x2={props.scale.width}
            y1={laneTop(props.lanes, key) + LANE_HEIGHT}
            y2={laneTop(props.lanes, key) + LANE_HEIGHT}
          />
          <text
            class={styles["laneLabel"]}
            x={0}
            y={laneTop(props.lanes, key) + LANE_HEIGHT / 2 + 4}
          >
            {t(`controlPanel.debriefing.timeline.lane.${key}`)}
          </text>
        </>
      )}
    </For>
  );
};

/** The rhythm lane: a bar for each span, green when perfusing and red when not, named when it fits. */
const RhythmLane: Component<PartProps> = (props) => (
  <For each={props.model.rhythms}>
    {(span) => (
      <g>
        <rect
          class={span.perfusing ? styles["rhythmOk"] : styles["rhythmNo"]}
          x={props.scale.x(span.startMs)}
          y={(LANE_HEIGHT - BAR_HEIGHT) / 2}
          width={Math.max(2, props.scale.x(span.endMs) - props.scale.x(span.startMs))}
          height={BAR_HEIGHT}
          rx={4}
        >
          <title>{`${span.name}, ${formatRunTime(span.startMs)} – ${formatRunTime(span.endMs)}`}</title>
        </rect>
        <Show
          when={
            props.scale.x(span.endMs) - props.scale.x(span.startMs) >
            span.name.length * CHAR_WIDTH + 10
          }
        >
          <text class={styles["spanText"]} x={props.scale.x(span.startMs) + 6} y={22}>
            {span.name}
          </text>
        </Show>
      </g>
    )}
  </For>
);

/** The line and the label of ROSC across the lanes. */
const Rosc: Component<RoscProps> = (props) => {
  const { t } = useTranslator();
  return (
    <g>
      <line
        class={styles["rosc"]}
        x1={props.scale.x(props.atMs)}
        x2={props.scale.x(props.atMs)}
        y1={-TOP_MARGIN + 4}
        y2={lanesHeight(props.lanes)}
      />
      <text class={styles["roscText"]} x={props.scale.x(props.atMs) + 4} y={-4}>
        {t("controlPanel.debriefing.timeline.rosc")}
      </text>
    </g>
  );
};

/** The minute axis under the lanes. */
const Axis: Component<LanesProps> = (props) => (
  <For each={Array.from({ length: props.scale.ticks + 1 }, (_, minute) => minute)}>
    {(minute) => (
      <>
        <line
          class={styles["tick"]}
          x1={props.scale.x(minute * 60_000)}
          x2={props.scale.x(minute * 60_000)}
          y1={lanesHeight(props.lanes)}
          y2={lanesHeight(props.lanes) + 5}
        />
        <Show when={minute % labelEvery(props.scale.minutes) === 0}>
          <text
            class={styles["axisText"]}
            x={props.scale.x(minute * 60_000)}
            y={lanesHeight(props.lanes) + 18}
            text-anchor="middle"
          >
            {axisLabel(minute)}
          </text>
        </Show>
      </>
    )}
  </For>
);

/** Props of the drawing with the width the card has. */
interface DrawingProps extends ModelProps {
  readonly availablePx: number;
}

/** The SVG: four lanes over the minute axis (CR-26). */
const Drawing: Component<DrawingProps> = (props) => {
  const { t } = useTranslator();
  const scale = (): Scale => scaleOf(props.model, props.availablePx);
  const lanes = (): readonly LaneKey[] => lanesOf(props.model);
  return (
    <svg
      class={styles["svg"]}
      viewBox={`0 0 ${String(scale().width)} ${String(TOP_MARGIN + lanesHeight(lanes()) + AXIS_HEIGHT)}`}
      width={scale().width}
      role="img"
      aria-label={t("controlPanel.debriefing.timeline.label")}
    >
      <g transform={`translate(0 ${String(TOP_MARGIN)})`}>
        <LaneFrames lanes={lanes()} scale={scale()} />
        <Show when={props.model.phases.length > 0}>
          <PhaseLane phases={props.model.phases} scale={scale()} />
        </Show>
        <g transform={`translate(0 ${String(laneTop(lanes(), "rhythm"))})`}>
          <RhythmLane model={props.model} scale={scale()} />
          <OverrideTicks marks={props.model.overrides} scale={scale()} />
        </g>
        <g transform={`translate(0 ${String(laneTop(lanes(), "cpr"))})`}>
          <SpanBars spans={props.model.cpr} scale={scale()} />
        </g>
        <g transform={`translate(0 ${String(laneTop(lanes(), "shocks"))})`}>
          <Shocks marks={props.model.shocks} scale={scale()} />
        </g>
        <Show when={props.model.roscMs}>
          {(rosc) => <Rosc atMs={rosc()} lanes={lanes()} scale={scale()} />}
        </Show>
        <g transform={`translate(0 ${String(laneTop(lanes(), "drugs"))})`}>
          <Drugs marks={props.model.drugs} scale={scale()} />
        </g>
        <Axis lanes={lanes()} scale={scale()} />
      </g>
    </svg>
  );
};

/** The width of an element and the way to follow it. */
interface MeasuredWidth {
  readonly width: () => number;
  readonly observe: (element: HTMLElement) => void;
}

/** Follows the width of an element; `fallback` while nothing is measured (no `ResizeObserver`). */
function createMeasuredWidth(fallback: number): MeasuredWidth {
  const [width, setWidth] = createSignal(fallback);
  let observer: ResizeObserver | undefined;
  onCleanup(() => {
    observer?.disconnect();
  });
  return {
    width,
    observe: (element): void => {
      if (typeof ResizeObserver === "undefined") {
        return;
      }
      observer?.disconnect();
      observer = new ResizeObserver((entries) => {
        const measured = entries.at(0)?.contentRect.width;
        if (measured !== undefined && measured > 0) {
          setWidth(measured);
        }
      });
      observer.observe(element);
    },
  };
}

/**
 * "Run timeline" (CR-26): a card under the key-time tiles with an SVG of the lanes Phases (with a
 * scenario), Rhythm, CPR, Shocks and Drugs over a minute axis from 0:00 to the end of the run.
 * Rhythm spans are green for a perfusing and red for a non-perfusing rhythm; CPR spans are in the
 * accent tint; shocks are bolts, drugs are dots with their name and ROSC is a line. The drawing
 * takes the width of the card and scrolls sideways when the run is longer than it.
 */
export const TimelineCard: Component<TimelineCardProps> = (props) => {
  const { t } = useTranslator();
  const measured = createMeasuredWidth(0);
  return (
    <Card variant="flat" title={t("controlPanel.debriefing.timeline.title")}>
      <Show
        when={props.model}
        fallback={<p class={styles["empty"]}>{t("controlPanel.debriefing.timeline.empty")}</p>}
      >
        {(model) => (
          <div
            class={styles["scroll"]}
            tabindex="0"
            role="group"
            aria-label={t("controlPanel.debriefing.timeline.scroll")}
            ref={(element) => {
              measured.observe(element);
            }}
          >
            <Drawing model={model()} availablePx={measured.width()} />
          </div>
        )}
      </Show>
      <Show when={props.model !== undefined && props.course}>
        {(course) => <p class={styles["course"]}>{course()}</p>}
      </Show>
    </Card>
  );
};
