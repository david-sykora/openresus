import { For, Show, createMemo } from "solid-js";

import type { SweepConfig } from "@openresus/device-sdk/sweep";
import type { Translator } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { plainText } from "../plain-text.js";
import { sweepConfigOf } from "./curve-sweep.js";
import { CURVE_ANATOMY } from "./CurveField.js";
import { fieldRect } from "./geometry.js";
import {
  LOZENGE_LARGE,
  LOZENGE_SMALL,
  SPIKE,
  STIM_CAP_TOP,
  STIM_OFFSET_X,
} from "./pacer-layout.js";
import { PACER_THEME } from "./pacer-theme.js";
import { visibleMarkerX } from "./QrsMarkers.js";
import { ScreenText } from "./ScreenText.js";
import { sameData } from "./stable.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type { FieldId } from "../menus/field-order.js";
import type { StimState } from "../pacer/pacer-markers.js";
import type { CurveView } from "./curve-view.js";
import type { PixelRect } from "./geometry.js";
import type { ScreenModel } from "./screen-model.js";
import type { PaletteName } from "./theme.js";
import type { Component } from "solid-js";

/** The points of a diamond of `size` px with its top left corner at `left`, `top` (the lozenges, C3-PAC-044, C3-PAC-046). */
function diamondPoints(left: number, top: number, size: number): string {
  const half = size / 2;
  return [
    [left + half, top],
    [left + size, top + half],
    [left + half, top + size],
    [left, top + half],
  ]
    .map(([x, y]) => `${String(x)},${String(y)}`)
    .join(" ");
}

/** Props of {@link PacerHeartRow}. */
export interface PacerHeartRowProps {
  /** Curve field 1. */
  readonly rect: PixelRect;
  /** The ECG colour of the palette (C3-PAC-041, C3-PAC-044). */
  readonly colour: string;
  /** `STIM` is drawn: flashing on, or steady (C3-PAC-042). */
  readonly stim: boolean;
  /** The large lozenge stands (C3-PAC-044). */
  readonly lozenge: boolean;
  readonly i18n: Translator;
}

/**
 * `STIM` and the large lozenge in the row of the heart symbol of curve field 1, 16 and 32 px right
 * of the heart's left edge (C3-PAC-041, C3-PAC-044). The machine says whether they stand; the
 * drawing has no timer of its own (OQ-815).
 */
export const PacerHeartRow: Component<PacerHeartRowProps> = (props) => {
  const heartX = CURVE_ANATOMY.heart.x;
  return (
    <g data-testid="pacer-heart-row">
      <Show when={props.lozenge}>
        <polygon
          data-testid="pacer-lozenge-large"
          points={diamondPoints(
            heartX + LOZENGE_LARGE.offsetX,
            props.rect.y + LOZENGE_LARGE.offsetY,
            LOZENGE_LARGE.size,
          )}
          fill={props.colour}
        />
      </Show>
      <Show when={props.stim}>
        <g data-testid="pacer-stim">
          <ScreenText
            textClass="label"
            x={heartX + STIM_OFFSET_X}
            y={baselineOf(props.rect.y + STIM_CAP_TOP, "label")}
            fill={props.colour}
          >
            {plainText(props.i18n, "device.monitorC3.msg.stim")}
          </ScreenText>
        </g>
      </Show>
    </g>
  );
};

/** Props of {@link PacerSpikes}. */
export interface PacerSpikesProps {
  readonly rect: PixelRect;
  readonly palette: PaletteName;
  /** The ECG colour of the palette, for the small lozenge. */
  readonly colour: string;
  /** The times of the delivered pulses, oldest first (C3-PAC-045). */
  readonly pulseTimesMs: readonly number[];
  /** The sweep of the curve field: where a moment is written and when it is erased. */
  readonly sweep: SweepConfig;
  /** The time now on the injected clock. */
  readonly nowMs: number;
  /** The small lozenge stands under each spike, in the QRS marker row of curve field 1 (C3-PAC-046). */
  readonly lozenges: boolean;
}

/**
 * The spikes of the delivered pulses in a curve field that shows a lead of the ECG cable: 1 px
 * lines of 46 px, 30 px above to 15 px below the baseline, at the place the trace is written at the
 * pulse and erased with it (C3-PAC-045); in curve field 1 a small lozenge of 5 px under each spike,
 * in the row of the QRS markers (C3-PAC-046). Whether the pulse captures does not matter.
 */
export const PacerSpikes: Component<PacerSpikesProps> = (props) => (
  <g data-testid="pacer-spikes">
    <For each={props.pulseTimesMs}>
      {(at) => {
        const x = createMemo(() => visibleMarkerX(props.sweep, props.nowMs, at));
        return (
          <Show when={x()}>
            {(left) => (
              <>
                <rect
                  data-testid="pacer-spike"
                  data-at={at}
                  x={Math.floor(left())}
                  y={props.rect.y + SPIKE.baselineY - SPIKE.above}
                  width={1}
                  height={SPIKE.above + 1 + SPIKE.below}
                  fill={entryOf(PACER_THEME, props.palette).spike}
                />
                <Show when={props.lozenges}>
                  <polygon
                    data-testid="pacer-lozenge-small"
                    data-at={at}
                    points={diamondPoints(
                      Math.floor(left()) + 0.5 - LOZENGE_SMALL.size / 2,
                      props.rect.y + LOZENGE_SMALL.top,
                      LOZENGE_SMALL.size,
                    )}
                    fill={props.colour}
                  />
                </Show>
              </>
            )}
          </Show>
        );
      }}
    </For>
  </g>
);

/** Nothing is sampled for the sweep that only places the markers. */
const NO_PATIENT = (): undefined => undefined;

/**
 * Whether the spikes stand in a curve field: it shows a lead of the ECG cable and a trace, and not
 * the pads lead `DE` or `DEauto` (C3-PAC-045, C3-PAC-048).
 *
 * @param view - The curve field.
 * @returns `true` when the pulses of the pacer are drawn in it.
 */
export function showsPacerSpikes(view: CurveView): boolean {
  return view.signal === "ecg" && view.trace === "trace" && !view.padsLead;
}

/** The pulses that get a spike in a curve field: none while it does not show a lead of the ECG cable (C3-PAC-045, C3-PAC-048). */
function spikePulsesOf(
  pulseTimesMs: readonly number[],
  view: CurveView | undefined,
): readonly number[] {
  return view === undefined || !showsPacerSpikes(view)
    ? []
    : pulseTimesMs.filter((at) => at >= view.spikesFrom);
}

/** `STIM` is drawn while it flashes on and while it is steady (C3-PAC-042). */
function isStimDrawn(stim: StimState): boolean {
  return stim === "on" || stim === "steady";
}

/** Props of {@link PacerCurveMarkers}. */
export interface PacerCurveMarkersProps {
  readonly model: ScreenModel;
  readonly i18n: Translator;
  readonly curves: readonly CurveView[];
}

/** Props of {@link FieldSpikes}. */
interface FieldSpikesProps {
  readonly model: ScreenModel;
  readonly curves: readonly CurveView[];
  readonly field: FieldId;
}

/**
 * The spikes of one curve field; the small lozenges only in curve field 1. The component stays
 * while the label of the field changes. The pulses that get a spike are those from the time the
 * machine gives (`spikesFrom`, C3-PAC-048): a pulse that was delivered while the field showed the
 * pads lead never gets one.
 */
const FieldSpikes: Component<FieldSpikesProps> = (props) => {
  const view = createMemo(() => props.curves.find((entry) => entry.field === props.field));
  const sweep = createMemo(() => {
    const current = view();
    return current === undefined
      ? undefined
      : sweepConfigOf(current, fieldRect(props.field), props.model.palette(), NO_PATIENT);
  });
  return (
    <Show when={sweep()}>
      {(config) => (
        <PacerSpikes
          rect={fieldRect(props.field)}
          palette={props.model.palette()}
          colour={entryOf(SCREEN_THEME, props.model.palette()).ecg}
          pulseTimesMs={spikePulsesOf(props.model.pacerMarkers().pulseTimesMs, view())}
          sweep={config()}
          nowMs={props.model.nowMs()}
          lozenges={props.field === "curve1"}
        />
      )}
    </Show>
  );
};

/**
 * The markers of the pacer on the curves, in pacer and in monitoring mode alike (C3-PAC-041 to
 * C3-PAC-048, C3-PAC-091): `STIM` and the large lozenge in the heart row of curve field 1, the
 * spikes in every curve field that shows a lead of the ECG cable, and the small lozenges in the
 * marker row of curve field 1. All of them come from the selector of the machine.
 */
export const PacerCurveMarkers: Component<PacerCurveMarkersProps> = (props) => {
  const upper = (): CurveView | undefined => props.curves.find((view) => view.field === "curve1");
  /** The curve fields that show an ECG; by field, so that the spikes of a field survive a change of its label. */
  const ecgFields = createMemo(
    () => props.curves.filter((view) => view.signal === "ecg").map((view) => view.field),
    [],
    { equals: sameData },
  );
  return (
    <g data-testid="pacer-markers">
      <Show when={upper()}>
        {(view) => (
          <PacerHeartRow
            rect={fieldRect(view().field)}
            colour={entryOf(SCREEN_THEME, props.model.palette()).ecg}
            stim={isStimDrawn(props.model.pacerMarkers().stim)}
            lozenge={props.model.pacerMarkers().lozenge}
            i18n={props.i18n}
          />
        )}
      </Show>
      <For each={ecgFields()}>
        {(field) => <FieldSpikes field={field} curves={props.curves} model={props.model} />}
      </For>
    </g>
  );
};
