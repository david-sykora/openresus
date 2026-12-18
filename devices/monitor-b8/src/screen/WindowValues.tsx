import { Match, Show, Switch } from "solid-js";

import { NibpValues } from "./NibpBody.js";
import { ScreenText } from "./ScreenText.js";
import { SCREEN_THEME } from "./theme.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";
import { ValueText } from "./ValueText.js";
import {
  FI_LINE_LEFT_PX,
  MAIN_VALUE_CENTRE_X,
  SECONDARY_LINE_PITCH_PX,
  etLabelRight,
  lineBaseline,
  mainValueCapTop,
} from "./window-layout.js";
import { lineLayoutOf } from "./window-lines.js";
import { HrIndicators, Spo2Indicators } from "./WindowIndicators.js";
import { WindowLine } from "./WindowLine.js";

import type { MainValueClass, MainValueWindowId } from "./window-layout.js";
import type { LineAnchor, WindowLine as WindowLineText } from "./window-lines.js";
import type { Co2Body, Spo2Body, WindowAlarm, WindowBody, WindowView } from "./windows.js";
import type { Component } from "solid-js";

/** Props of the bodies. */
interface BodyProps<TBody> {
  readonly view: WindowView;
  readonly body: TBody;
}

/** Props of {@link MainValue}. */
interface MainValueProps {
  readonly view: WindowView;
  readonly windowId: MainValueWindowId;
  readonly text: string;
  readonly typeClass: MainValueClass;
}

/** The main value of a window, centred on the fixed x of its window (B8-SCR-095, B8-SCR-119). */
const MainValue: Component<MainValueProps> = (props) => (
  <ValueText
    text={props.text}
    typeClass={props.typeClass}
    anchor="middle"
    x={MAIN_VALUE_CENTRE_X[props.windowId]}
    capTop={mainValueCapTop(
      props.windowId,
      props.view.box.height,
      TYPE_CLASSES[props.typeClass].capPx,
    )}
    colour={SCREEN_THEME[props.view.colour]}
    alarm={props.view.alarm}
    testId="window-value"
  />
);

/** Props of {@link LineView}. */
interface LineViewProps {
  readonly view: WindowView;
  readonly line: WindowLineText;
  /** The line is centred on the window or starts at +8. */
  readonly anchor: LineAnchor;
  /** The baseline, in px from the top of the window. */
  readonly baseline: number;
  /** The priority fill of the line while it is in the on phase of its alarm (B8-ALM-093, OQ-1471). */
  readonly alarm: WindowAlarm | undefined;
  readonly testId: string;
}

/** A line of three parts (PR, RR) or two parts (Fi) at the bottom of a window (B8-SCR-119). */
const LineView: Component<LineViewProps> = (props) => (
  <WindowLine
    layout={lineLayoutOf(
      props.line,
      props.anchor,
      props.anchor === "centre" ? props.view.box.width / 2 : FI_LINE_LEFT_PX,
    )}
    baseline={props.baseline}
    colour={SCREEN_THEME[props.view.colour]}
    alarm={props.alarm}
    testId={props.testId}
  />
);

/** The SpO2 window: the value and, while `Show Pulse Rate` is on, the PR line at the bottom (B8-SCR-119). */
const Spo2Values: Component<BodyProps<Spo2Body>> = (props) => (
  <>
    <MainValue view={props.view} windowId="spo2" text={props.body.value} typeClass="valueXL" />
    <Spo2Indicators view={props.view} body={props.body} />
    <Show when={props.body.pulseRate}>
      {(line) => (
        <LineView
          view={props.view}
          line={line()}
          anchor="centre"
          baseline={lineBaseline(props.view.box.height)}
          alarm={props.view.lineAlarm}
          testId="window-pulse-rate"
        />
      )}
    </Show>
  </>
);

/** The CO2 window: EtCO2 with the label `Et` left of it, the Fi and RR lines at the bottom (B8-SCR-119). */
const Co2Values: Component<BodyProps<Co2Body>> = (props) => {
  const capTop = (): number =>
    mainValueCapTop("co2", props.view.box.height, TYPE_CLASSES.valueXL.capPx);
  return (
    <>
      <MainValue view={props.view} windowId="co2" text={props.body.value} typeClass="valueXL" />
      <ScreenText
        typeClass="winLabel"
        anchor="end"
        x={etLabelRight()}
        y={baselineOf(capTop(), "winLabel")}
        fill={SCREEN_THEME[props.view.colour]}
        testId="window-et"
      >
        {props.body.label}
      </ScreenText>
      <LineView
        view={props.view}
        line={props.body.fi}
        anchor="start"
        baseline={lineBaseline(props.view.box.height) - SECONDARY_LINE_PITCH_PX}
        alarm={undefined}
        testId="window-fi"
      />
      <LineView
        view={props.view}
        line={props.body.rr}
        anchor="centre"
        baseline={lineBaseline(props.view.box.height)}
        alarm={props.view.lineAlarm}
        testId="window-rr"
      />
    </>
  );
};

/** What a body of a kind has in common. */
interface KindOf<TKind extends WindowBody["kind"]> {
  readonly kind: TKind;
}

/** The body of a window of a kind. */
type BodyOfKind<TKind extends WindowBody["kind"]> = Extract<WindowBody, KindOf<TKind>>;

/** Whether a body is of a kind. */
function isKind<TKind extends WindowBody["kind"]>(
  body: WindowBody,
  kind: TKind,
): body is BodyOfKind<TKind> {
  return body.kind === kind;
}

/** The body of a window when it is of a kind. */
function bodyOf<TKind extends WindowBody["kind"]>(
  view: WindowView,
  kind: TKind,
): BodyOfKind<TKind> | undefined {
  return isKind(view.body, kind) ? view.body : undefined;
}

/** Props of {@link WindowValues}. */
export interface WindowValuesProps {
  readonly view: WindowView;
}

/**
 * The value fields of a window below its header, with the classes and positions of B8-SCR-119; a
 * field without a valid value shows `---` in its class (B8-SCR-095).
 */
export const WindowValues: Component<WindowValuesProps> = (props) => (
  <g data-testid="window-values">
    <Switch>
      <Match when={bodyOf(props.view, "hr")}>
        {(body) => (
          <>
            <MainValue view={props.view} windowId="hr" text={body().value} typeClass="valueXL" />
            <HrIndicators view={props.view} body={body()} />
          </>
        )}
      </Match>
      <Match when={bodyOf(props.view, "spo2")}>
        {(body) => <Spo2Values view={props.view} body={body()} />}
      </Match>
      <Match when={bodyOf(props.view, "co2")}>
        {(body) => <Co2Values view={props.view} body={body()} />}
      </Match>
      <Match when={bodyOf(props.view, "temp")}>
        {(body) => (
          <MainValue view={props.view} windowId="temp" text={body().value} typeClass="valueS" />
        )}
      </Match>
      <Match when={bodyOf(props.view, "nibp")}>
        {(body) => <NibpValues view={props.view} body={body()} />}
      </Match>
    </Switch>
  </g>
);
