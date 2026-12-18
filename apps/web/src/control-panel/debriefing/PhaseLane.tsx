import { For, Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { formatRunTime } from "../shell/format-run-time.js";
import { BAR_HEIGHT, LANE_HEIGHT, fittedLabel } from "./lane-layout.js";
import styles from "./timeline-card.module.css";

import type { PhaseLaneKind } from "./scenario-course.js";
import type { PhaseSpan } from "./timeline-model.js";
import type { Scale } from "./timeline-scale.js";
import type { Component } from "solid-js";

/** Props of {@link PhaseLane}. */
export interface PhaseLaneProps {
  readonly phases: readonly PhaseSpan[];
  readonly scale: Scale;
}

function kindClass(kind: PhaseLaneKind): string | undefined {
  switch (kind) {
    case "deterioration":
      return styles["phaseDeterioration"];
    case "end":
      return styles["phaseEnd"];
    case "normal":
      return styles["phaseNormal"];
    default: {
      const unexpected: never = kind;
      return unexpected;
    }
  }
}

/** The label drawn in the bar of a phase: its title, cut to the width of the bar. */
function labelOf(span: PhaseSpan, scale: Scale): string {
  return fittedLabel(span.title, scale.x(span.endMs) - scale.x(span.startMs));
}

/**
 * The lane "Phases" (DB-01): one bar per phase instance with its title; a deterioration phase has
 * the danger tint, the end of the story the ok tint and the others the raised surface.
 */
export const PhaseLane: Component<PhaseLaneProps> = (props) => (
  <For each={props.phases}>
    {(span) => (
      <g>
        <rect
          class={kindClass(span.kind)}
          x={props.scale.x(span.startMs)}
          y={(LANE_HEIGHT - BAR_HEIGHT) / 2}
          width={Math.max(2, props.scale.x(span.endMs) - props.scale.x(span.startMs))}
          height={BAR_HEIGHT}
          rx={4}
        >
          <title>{`${span.title}, ${formatRunTime(span.startMs)} – ${formatRunTime(span.endMs)}`}</title>
        </rect>
        <Show when={labelOf(span, props.scale) !== ""}>
          <text class={styles["spanText"]} x={props.scale.x(span.startMs) + 6} y={22}>
            {labelOf(span, props.scale)}
          </text>
        </Show>
      </g>
    )}
  </For>
);

/** Props of {@link OverrideTicks}. */
export interface OverrideTicksProps {
  /** The run times the patient was changed by hand. */
  readonly marks: readonly number[];
  readonly scale: Scale;
}

/** Width of an override tick. */
const TICK_WIDTH = 3;
/** Height of an override tick. */
const TICK_HEIGHT = 12;

/** A small warn tick on the rhythm lane for each manual change of the patient, with the tooltip "Changed by hand" (DB-01). */
export const OverrideTicks: Component<OverrideTicksProps> = (props) => {
  const { t } = useTranslator();
  return (
    <For each={props.marks}>
      {(atMs) => (
        <rect
          class={styles["overrideTick"]}
          x={props.scale.x(atMs) - TICK_WIDTH / 2}
          y={1}
          width={TICK_WIDTH}
          height={TICK_HEIGHT}
        >
          <title>{t("controlPanel.debriefing.timeline.override")}</title>
        </rect>
      )}
    </For>
  );
};
