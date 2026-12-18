import { Show } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { ScreenText } from "./ScreenText.js";
import { AlarmOffBell, FocusOutline, LimitGlyph } from "./Symbols.js";
import { SCREEN_THEME } from "./theme.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";
import { BELL_TOP, HEADER_LABEL, HEADER_UNIT, LIMITS_CAP_TOP } from "./window-layout.js";
import { limitText, limitsLayoutOf, messageLayoutOf } from "./window-limits.js";
import { WindowValues } from "./WindowValues.js";

import type { ScreenBox } from "./layout.js";
import type { LimitsLayout, MessageLayout } from "./window-limits.js";
import type { WindowView } from "./windows.js";
import type { Component } from "solid-js";

/** The box of the window in its own coordinates, from its top-left pixel. */
function localBox(view: WindowView): ScreenBox {
  return { left: 0, top: 0, width: view.box.width, height: view.box.height };
}

/** Props of the parts of a window that need its view and the language. */
interface WindowPartProps {
  readonly view: WindowView;
  readonly i18n: Translator;
}

/** Props of {@link WindowBell}. */
interface WindowBellProps extends WindowPartProps {
  /** The left edge of the symbol. */
  readonly left: number;
}

/** Props of {@link WindowMessageView}. */
interface WindowMessageProps extends WindowPartProps {
  readonly text: string;
}

/** The alarm-off symbol of a window at the left edge it is given (B8-SCR-041). */
const WindowBell: Component<WindowBellProps> = (props) => (
  <Show when={props.view.alarmOff}>
    <AlarmOffBell
      x={props.left}
      y={BELL_TOP}
      colour={SCREEN_THEME[props.view.colour]}
      background={SCREEN_THEME.background}
    />
  </Show>
);

/** The limits at the top right (B8-SCR-039, B8-SCR-040, B8-SCR-118) and the alarm-off symbol left of them (B8-SCR-041). */
const WindowLimitsView: Component<WindowPartProps> = (props) => {
  const colour = (): string => SCREEN_THEME[props.view.colour];
  const offText = (): string => props.i18n.t("device.monitorB8.screen.limitOff");
  const layout = (): LimitsLayout =>
    limitsLayoutOf(props.view.limits, offText(), props.view.box.width);
  const baseline = baselineOf(LIMITS_CAP_TOP, "winLabel");
  return (
    <g data-testid="window-limits">
      <Show when={props.view.limits.prefix}>
        {(prefix) => (
          <ScreenText
            typeClass="winLabel"
            anchor="end"
            x={layout().prefixRight ?? 0}
            y={baseline}
            fill={colour()}
            testId="limit-prefix"
          >
            {prefix()}
          </ScreenText>
        )}
      </Show>
      <ScreenText
        typeClass="winLabel"
        anchor="end"
        x={layout().lowRight}
        y={baseline}
        fill={colour()}
        testId="limit-low"
      >
        {limitText(props.view.limits.low, offText())}
      </ScreenText>
      <LimitGlyph
        x={layout().glyphLeft}
        capTop={LIMITS_CAP_TOP}
        capPx={TYPE_CLASSES.winLabel.capPx}
        colour={colour()}
      />
      <ScreenText
        typeClass="winLabel"
        anchor="end"
        x={layout().highRight}
        y={baseline}
        fill={colour()}
        testId="limit-high"
      >
        {limitText(props.view.limits.high, offText())}
      </ScreenText>
      <WindowBell view={props.view} i18n={props.i18n} left={layout().bellLeft} />
    </g>
  );
};

/** A window message in place of the limits: right-aligned in the parameter colour (B8-SCR-043). */
const WindowMessageView: Component<WindowMessageProps> = (props) => {
  const layout = (): MessageLayout => messageLayoutOf(props.text, props.view.box.width);
  return (
    <g data-testid="window-message-area">
      <ScreenText
        typeClass="winLabel"
        anchor="end"
        x={layout().right}
        y={baselineOf(LIMITS_CAP_TOP, "winLabel")}
        fill={SCREEN_THEME[props.view.colour]}
        testId="window-message"
      >
        {props.text}
      </ScreenText>
      <WindowBell view={props.view} i18n={props.i18n} left={layout().bellLeft} />
    </g>
  );
};

/** Props of {@link ParameterWindow}. */
export interface ParameterWindowProps {
  readonly view: WindowView;
  /** The window has the focus outline (B8-SCR-079). */
  readonly focused: boolean;
  readonly i18n: Translator;
}

/**
 * A parameter window: the header with its label, unit, limits and alarm-off symbol, and the value
 * fields (B8-SCR-037 to B8-SCR-045, B8-SCR-048); it draws no outline, the separator grid does
 * (B8-SCR-009). Positions are offsets from the top-left pixel of the window. It renders its view
 * and the focus; it decides nothing (UI-41).
 */
export const ParameterWindow: Component<ParameterWindowProps> = (props) => {
  const colour = (): string => SCREEN_THEME[props.view.colour];
  return (
    <g
      data-testid={`window-${props.view.id}`}
      data-window={props.view.id}
      data-focused={props.focused}
      transform={`translate(${String(props.view.box.left)} ${String(props.view.box.top)})`}
    >
      <ScreenText
        typeClass="winLabel"
        x={HEADER_LABEL.x}
        y={baselineOf(HEADER_LABEL.capTop, "winLabel")}
        fill={colour()}
        testId="window-label"
      >
        {props.view.label}
      </ScreenText>
      <ScreenText
        typeClass="winLabel"
        anchor="middle"
        x={HEADER_UNIT.centreX}
        y={baselineOf(HEADER_UNIT.capTop, "winLabel")}
        fill={colour()}
        testId="window-unit"
      >
        {props.view.unit}
      </ScreenText>
      <Show
        when={props.view.message}
        fallback={<WindowLimitsView view={props.view} i18n={props.i18n} />}
      >
        {(text) => <WindowMessageView view={props.view} i18n={props.i18n} text={text()} />}
      </Show>
      <WindowValues view={props.view} />
      <Show when={props.focused}>
        <FocusOutline box={localBox(props.view)} colour={SCREEN_THEME.focus} />
      </Show>
    </g>
  );
};
