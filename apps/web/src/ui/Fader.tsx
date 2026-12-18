import { Show } from "solid-js";

import { classNames } from "./class-names.js";
import { createFaderGestures } from "./fader-gestures.js";
import { fractionOfValue } from "./fader-math.js";
import styles from "./Fader.module.css";

import type { FaderGestureSource } from "./fader-gestures.js";
import type { FaderOrientation, FaderScale } from "./fader-math.js";
import type { Component } from "solid-js";

/**
 * What a fader's fill says about its value: `sent` is the value the patient has (ink),
 * `draft` an unsent value and `trend` a running trend (both in the warn colour), `disabled` a fader
 * that cannot be operated (muted).
 */
export type FaderTone = "sent" | "draft" | "trend" | "disabled";

/** Props of {@link Fader}. */
export interface FaderProps {
  /** Accessible name of the slider, for example the name of the vital sign. */
  readonly label: string;
  /** The value as a person says it, for `aria-valuetext` ("92 %"). */
  readonly valueText: string;
  /** The way the value grows: upwards or to the right. */
  readonly orientation: FaderOrientation;
  /** The lowest value. */
  readonly min: number;
  /** The highest value. */
  readonly max: number;
  /** One step: an arrow key and the grid of a pointer position. */
  readonly step: number;
  /** One large step: PageUp and PageDown. */
  readonly largeStep: number;
  /** The value now. The owner updates it from `onInput`. */
  readonly value: number;
  /** Decimal places of a value; the end labels show them. */
  readonly decimals: number;
  /** What the fill says; `disabled` also makes the fader inoperable. */
  readonly tone: FaderTone;
  /**
   * Where a running change ends (MX-117): a 2 px marker across the track in the warn colour. It is
   * decoration (`aria-hidden`); the owner says the target in `valueText`. `undefined` draws none.
   */
  readonly target?: number | undefined;
  /**
   * The value comes from the snapshots, so the fill and the handle glide from one to the next over
   * `FADER_GLIDE_MS` (MX-118). A dragged, keyed or typed value is never smooth, and with
   * `prefers-reduced-motion: reduce` nothing glides.
   */
  readonly smooth?: boolean;
  /** Writes a value for the end labels; the default shows `decimals` decimal places. */
  readonly formatValue?: (value: number) => string;
  /** Called with every changed value while the pointer moves and when a key press changes the value. */
  readonly onInput: (value: number) => void;
  /** Called with the final value on release of the pointer and after each key press that changes the value. */
  readonly onCommit: (value: number) => void;
}

function toneClass(tone: FaderTone): string | undefined {
  switch (tone) {
    case "sent":
      return undefined;
    case "draft":
      return styles["toneDraft"];
    case "trend":
      return styles["toneTrend"];
    case "disabled":
      return styles["toneDisabled"];
    default: {
      const unexpected: never = tone;
      return unexpected;
    }
  }
}

/** The scale of a fader as a live view of its props: each read takes the current value. */
function scaleOf(props: FaderProps): FaderScale {
  return {
    get min(): number {
      return props.min;
    },
    get max(): number {
      return props.max;
    },
    get step(): number {
      return props.step;
    },
    get decimals(): number {
      return props.decimals;
    },
  };
}

/** What the gestures of a fader read from its props and the box of its track. */
function gestureSource(
  props: FaderProps,
  trackRect: () => DOMRect | undefined,
): FaderGestureSource {
  return {
    trackRect,
    scale: () => scaleOf(props),
    orientation: () => props.orientation,
    largeStep: () => props.largeStep,
    value: () => props.value,
    disabled: () => props.tone === "disabled",
    onInput: (value: number): void => {
      props.onInput(value);
    },
    onCommit: (value: number): void => {
      props.onCommit(value);
    },
  };
}

/**
 * A slider that fills the space its owner gives it, vertical or horizontal (MX-01, MX-02). A press on
 * the track sets the value at that point and a drag follows it with the pointer captured; the arrows
 * move one step, PageUp and PageDown one large step, Home and End go to the limits. The
 * ends are labelled with the limits, the max at the top (vertical) or the right (horizontal). The
 * value maths is in `fader-math.ts` and the gestures in `fader-gestures.ts`; the owner decides what
 * a value means and when it is sent. While a change runs, the owner gives the value of the snapshot
 * and the end of the change: the fill and the handle stand at the value and glide (MX-117, MX-118), a
 * marker stands at the target.
 */
export const Fader: Component<FaderProps> = (props) => {
  let track: HTMLDivElement | undefined;
  const disabled = (): boolean => props.tone === "disabled";
  const format = (value: number): string =>
    props.formatValue === undefined ? value.toFixed(props.decimals) : props.formatValue(value);
  const gestures = createFaderGestures(gestureSource(props, () => track?.getBoundingClientRect()));

  return (
    <div
      class={classNames([
        styles["fader"],
        props.orientation === "vertical" ? styles["vertical"] : styles["horizontal"],
        toneClass(props.tone),
        props.smooth === true ? styles["smooth"] : undefined,
      ])}
    >
      <span class={styles["end"]} aria-hidden="true" data-end="max">
        {format(props.max)}
      </span>
      <div
        role="slider"
        class={styles["control"]}
        tabindex={disabled() ? -1 : 0}
        aria-label={props.label}
        aria-orientation={props.orientation}
        aria-valuemin={props.min}
        aria-valuemax={props.max}
        aria-valuenow={props.value}
        aria-valuetext={props.valueText}
        aria-disabled={disabled() ? "true" : undefined}
        onPointerDown={gestures.onPointerDown}
        onPointerMove={gestures.onPointerMove}
        onPointerUp={gestures.onPointerUp}
        onPointerCancel={gestures.onPointerCancel}
        onKeyDown={gestures.onKeyDown}
      >
        <div
          ref={(element) => {
            track = element;
          }}
          class={styles["track"]}
          style={{
            "--fader-fraction": String(fractionOfValue(scaleOf(props), props.value)),
            "--fader-target-fraction": String(fractionOfValue(scaleOf(props), props.target ?? 0)),
          }}
        >
          <div class={styles["fill"]} />
          <Show when={props.target !== undefined}>
            <div class={styles["target"]} aria-hidden="true" data-testid="fader-target" />
          </Show>
          <div class={styles["line"]} />
        </div>
      </div>
      <span class={styles["end"]} aria-hidden="true" data-end="min">
        {format(props.min)}
      </span>
    </div>
  );
};
