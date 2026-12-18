import { Show, createMemo } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { plainText } from "../plain-text.js";
import { AreaValue } from "./AreaValue.js";
import { HeaderBand } from "./HeaderBand.js";
import { VITAL_COLUMN_WIDTH } from "./layout.js";
import { RrValue } from "./RrValue.js";
import { useScreen } from "./screen-context.js";
import { Bell } from "./Shapes.js";
import { SPO2_BOX_COLOURS, areaColours } from "./theme.js";
import {
  CO2_AREA,
  HR_AREA,
  NIBP_AREA,
  PRESSURE_AREA,
  PULSE_BAR_STROKE,
  SPO2_AREA,
  areaHeight,
  bellTop,
} from "./vital-layout.js";

import type { AreaColours } from "./theme.js";
import type {
  Co2Area,
  HeaderLabel,
  HrArea,
  NibpArea,
  Spo2Area,
  TempArea,
  VitalArea,
} from "./vital-areas.js";
import type { Accessor, Component, JSX } from "solid-js";

/** Props of the view of one area. */
export interface AreaViewProps<TArea extends VitalArea> {
  readonly area: TArea;
  /** Top of the area in screen px. */
  readonly top: number;
}

/** Props of {@link AreaFrame}. */
interface AreaFrameProps extends AreaViewProps<VitalArea> {
  readonly children?: JSX.Element;
}

/**
 * The text of a header label.
 *
 * @param i18n - Translator of the session language.
 * @param label - A catalogue key.
 * @returns The text.
 */
export function headerLabelText(i18n: Translator, label: HeaderLabel): string {
  return plainText(i18n, label.key);
}

function useAreaColours(area: () => VitalArea): Accessor<AreaColours> {
  const screen = useScreen();
  return createMemo(() => areaColours(screen.palette(), area().id, area().coloured));
}

/** The coloured box of the SpO2 area, if it has one (L15-SPO-006, L15-SPO-009). */
function boxColour(area: VitalArea): string | undefined {
  if (area.id !== "spo2" || area.box === "none") {
    return undefined;
  }
  return area.box === "advisory" ? SPO2_BOX_COLOURS.advisory : SPO2_BOX_COLOURS.view;
}

/** The header band, the alarm bell and the content of an area (L15-SCR-080, L15-SCR-021). */
const AreaFrame: Component<AreaFrameProps> = (props) => {
  const screen = useScreen();
  const colours = useAreaColours(() => props.area);
  const unit = (): string | undefined =>
    props.area.unit === undefined ? undefined : plainText(screen.i18n, props.area.unit);
  return (
    <g data-testid={`area-${props.area.id}`}>
      <Show when={boxColour(props.area)}>
        {(box) => (
          <rect
            x={0}
            y={props.top}
            width={VITAL_COLUMN_WIDTH}
            height={areaHeight(props.area.id)}
            fill={box()}
            data-testid="spo2-box"
          />
        )}
      </Show>
      <HeaderBand
        top={props.top}
        label={headerLabelText(screen.i18n, props.area.header)}
        unit={unit()}
        fill={boxColour(props.area) === undefined ? colours().header : SPO2_BOX_COLOURS.number}
        band={boxColour(props.area) ?? (props.area.id === "hr" ? undefined : screen.palette().band)}
      />
      <Bell y={props.top + bellTop(props.area.id)} fill={colours().value} />
      {props.children}
    </g>
  );
};

/** The HR area (L15-SCR-081). */
export const HrAreaView: Component<AreaViewProps<HrArea>> = (props) => {
  const colours = useAreaColours(() => props.area);
  return (
    <AreaFrame area={props.area} top={props.top}>
      <AreaValue
        state={props.area.value}
        textClass="hrValue"
        x={HR_AREA.valueRight}
        y={props.top + HR_AREA.valueBaseline}
        anchor="end"
        fill={colours().value}
      />
    </AreaFrame>
  );
};

/** The SpO2 area (L15-SCR-082): pulse strength bar and value. */
export const Spo2AreaView: Component<AreaViewProps<Spo2Area>> = (props) => {
  const baseColours = useAreaColours(() => props.area);
  /** In a box the number is dark; an advisory toggles it with white at 1 Hz (L15-SPO-009). */
  const colours = (): Pick<AreaColours, "value"> => {
    const { box, numberDark } = props.area;
    if (box === "none") {
      return baseColours();
    }
    return {
      value:
        box === "advisory" && !numberDark ? SPO2_BOX_COLOURS.numberLight : SPO2_BOX_COLOURS.number,
    };
  };
  const { pulseBar } = SPO2_AREA;
  const inner = (): number => pulseBar.height - PULSE_BAR_STROKE;
  return (
    <AreaFrame area={props.area} top={props.top}>
      <rect
        x={pulseBar.x + PULSE_BAR_STROKE / 2}
        y={props.top + pulseBar.y + PULSE_BAR_STROKE / 2}
        width={pulseBar.width - PULSE_BAR_STROKE}
        height={inner()}
        fill="none"
        stroke={colours().value}
        stroke-width={PULSE_BAR_STROKE}
        data-testid="pulse-bar"
      />
      <rect
        x={pulseBar.x + PULSE_BAR_STROKE}
        y={
          props.top +
          pulseBar.y +
          PULSE_BAR_STROKE +
          (inner() - PULSE_BAR_STROKE) * (1 - props.area.pulseFill)
        }
        width={pulseBar.width - 2 * PULSE_BAR_STROKE}
        height={(inner() - PULSE_BAR_STROKE) * props.area.pulseFill}
        fill={colours().value}
        data-testid="pulse-fill"
      />
      <AreaValue
        state={props.area.value}
        textClass="largeValue"
        x={SPO2_AREA.valueRight}
        y={props.top + SPO2_AREA.valueBaseline}
        anchor="end"
        fill={colours().value}
      />
    </AreaFrame>
  );
};

/** The CO2 area (L15-SCR-083): RR and EtCO2. */
export const Co2AreaView: Component<AreaViewProps<Co2Area>> = (props) => {
  const colours = useAreaColours(() => props.area);
  return (
    <AreaFrame area={props.area} top={props.top}>
      <RrValue
        rate={props.area.rr}
        x={CO2_AREA.rrLeft}
        y={props.top + CO2_AREA.rrBaseline}
        fill={colours().value}
      />
      <AreaValue
        state={props.area.value}
        textClass="largeValue"
        x={CO2_AREA.valueRight}
        y={props.top + CO2_AREA.valueBaseline}
        anchor="end"
        fill={colours().value}
      />
    </AreaFrame>
  );
};

/** The TEMP area in the place of P2 (L15-SCR-086). */
export const TempAreaView: Component<AreaViewProps<TempArea>> = (props) => {
  const colours = useAreaColours(() => props.area);
  return (
    <AreaFrame area={props.area} top={props.top}>
      <AreaValue
        state={props.area.value}
        textClass="largeValue"
        x={PRESSURE_AREA.valueRight}
        y={props.top + PRESSURE_AREA.primaryBaseline}
        anchor="end"
        fill={colours().value}
      />
    </AreaFrame>
  );
};

/** The NIBP area (L15-SCR-085): systolic over diastolic, MAP and the interval countdown. */
export const NibpAreaView: Component<AreaViewProps<NibpArea>> = (props) => {
  const colours = useAreaColours(() => props.area);
  return (
    <AreaFrame area={props.area} top={props.top}>
      <AreaValue
        state={props.area.systolic}
        textClass="largeValue"
        x={NIBP_AREA.valueRight}
        y={props.top + NIBP_AREA.primaryBaseline}
        anchor="end"
        fill={colours().value}
      />
      <AreaValue
        state={props.area.diastolic}
        textClass="largeValue"
        x={NIBP_AREA.valueRight}
        y={props.top + NIBP_AREA.secondaryBaseline}
        anchor="end"
        fill={colours().value}
      />
      <AreaValue
        state={props.area.mean}
        textClass="smallValue"
        x={NIBP_AREA.meanLeft}
        y={props.top + NIBP_AREA.meanBaseline}
        anchor="start"
        fill={colours().value}
      />
      <AreaValue
        state={
          props.area.countdown === undefined
            ? { kind: "blank" }
            : { kind: "text", text: props.area.countdown }
        }
        textClass="header"
        x={NIBP_AREA.countdownLeft}
        y={props.top + NIBP_AREA.countdownBaseline}
        anchor="start"
        fill={colours().value}
      />
    </AreaFrame>
  );
};
