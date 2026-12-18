import { For, Match, Switch } from "solid-js";

import { DIVIDER } from "./layout.js";
import { useScreen } from "./screen-context.js";
import {
  Co2AreaView,
  HrAreaView,
  NibpAreaView,
  Spo2AreaView,
  TempAreaView,
} from "./VitalAreaViews.js";

import type { PlacedArea } from "./vital-areas.js";
import type { Component } from "solid-js";

/** Props of {@link AreaSwitch}. */
interface AreaSwitchProps {
  readonly placed: PlacedArea;
}

/** The view of one placed area, chosen by its kind. */
const AreaSwitch: Component<AreaSwitchProps> = (props) => (
  <Switch>
    <Match when={props.placed.area.id === "hr" ? props.placed.area : undefined}>
      {(area) => <HrAreaView area={area()} top={props.placed.top} />}
    </Match>
    <Match when={props.placed.area.id === "spo2" ? props.placed.area : undefined}>
      {(area) => <Spo2AreaView area={area()} top={props.placed.top} />}
    </Match>
    <Match when={props.placed.area.id === "co2" ? props.placed.area : undefined}>
      {(area) => <Co2AreaView area={area()} top={props.placed.top} />}
    </Match>
    <Match when={props.placed.area.id === "temp" ? props.placed.area : undefined}>
      {(area) => <TempAreaView area={area()} top={props.placed.top} />}
    </Match>
    <Match when={props.placed.area.id === "nibp" ? props.placed.area : undefined}>
      {(area) => <NibpAreaView area={area()} top={props.placed.top} />}
    </Match>
  </Switch>
);

/**
 * The vital column (L15-SCR-019): the divider and the visible areas stacked
 * from the top (L15-SCR-087).
 */
export const VitalColumn: Component = () => {
  const screen = useScreen();
  return (
    <g data-testid="vital-column">
      <rect
        x={DIVIDER.x}
        y={DIVIDER.y}
        width={DIVIDER.width}
        height={DIVIDER.height}
        fill={screen.palette().divider}
      />
      <For each={screen.areas()}>{(placed) => <AreaSwitch placed={placed} />}</For>
    </g>
  );
};
