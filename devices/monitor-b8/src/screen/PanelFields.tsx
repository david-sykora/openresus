import { Show } from "solid-js";

import { plainText } from "../plain-text.js";
import { LABEL_BREAK, labelLines } from "./label-lines.js";
import { Label } from "./Label.js";
import { centredCapTop, currentChoice, textColour } from "./panel-control-support.js";
import {
  BUTTON_LABEL_PITCH_PX,
  LIST_ARROW_BOX_WIDTH,
  LIST_TRIANGLE,
  LIST_VALUE_LEFT,
  MARK_LABEL_GAP,
  MARK_LEFT,
  MARK_SIZE,
  SPINNER_TRIANGLE,
  listValueWidth,
} from "./panel-layout.js";
import { ButtonBody } from "./PanelButtons.js";
import { Mark, Speaker, Triangle } from "./PanelSymbols.js";
import { ScreenText } from "./ScreenText.js";
import { SCREEN_THEME } from "./theme.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";

import type {
  CheckboxControl,
  ChoiceControl,
  PanelValues,
  RadioControl,
} from "../menus/menu-definition.js";
import type { ControlViewProps, ValueViewProps } from "./panel-control-support.js";
import type { Component } from "solid-js";

/** The size of the speakers of a volume spinner: a small one lowers, a large one raises (B8-SCR-073, OQ-1431). */
const SPEAKER_SMALL_PX = 10;
const SPEAKER_LARGE_PX = 22;

/** A drop-down list: the value at +8, in two lines when it is wider than the room before the triangle, and the triangle 20 px from the right; open, the field is blank `listFill` and its 45 px arrow box `tabSelected` (B8-SCR-073, B8-SCR-086, OQ-1373). */
export const ListView: Component<ValueViewProps<ChoiceControl>> = (props) => {
  const right = (): number => props.box.left + props.box.width;
  return (
    <>
      <ButtonBody box={props.box} enabled={props.control.enabled} active={false} />
      <Show when={props.listOpen}>
        <rect
          x={props.box.left}
          y={props.box.top}
          width={props.box.width}
          height={props.box.height}
          fill={SCREEN_THEME.listFill}
        />
        <rect
          data-testid="list-arrow-box"
          x={right() - LIST_ARROW_BOX_WIDTH}
          y={props.box.top}
          width={LIST_ARROW_BOX_WIDTH}
          height={props.box.height}
          fill={SCREEN_THEME.tabSelected}
        />
      </Show>
      <Show when={!props.listOpen}>
        <Label
          lines={labelLines(
            currentChoice(props.i18n, props.control.choices, props.values, props.control.id),
            "button",
            listValueWidth(props.box.width),
          )}
          typeClass="button"
          anchor="start"
          x={props.box.left + LIST_VALUE_LEFT}
          top={props.box.top}
          height={props.box.height}
          pitch={BUTTON_LABEL_PITCH_PX}
          fill={textColour(props.control.enabled)}
          testId="list-value"
        />
      </Show>
      <Triangle
        x={right() - LIST_TRIANGLE.rightInset - LIST_TRIANGLE.width}
        y={props.box.top + (props.box.height - LIST_TRIANGLE.height) / 2}
        width={LIST_TRIANGLE.width}
        height={LIST_TRIANGLE.height}
        direction="down"
        colour={props.listOpen ? SCREEN_THEME.menuText : textColour(props.control.enabled)}
        testId="list-triangle"
      />
    </>
  );
};

/** Props of {@link SpinnerSteps}. */
interface SpinnerStepsProps extends ValueViewProps<ChoiceControl> {
  readonly colour: string;
}

/** Whether the value of a control is its first choice, the minimum of a spinner (B8-SCR-073). */
function atMinimum(values: PanelValues, id: string): boolean {
  return (values.numbers.get(id) ?? 0) <= 0;
}

/** The two steps of a spinner: a down and an up triangle, or the small and the large speaker of a volume spinner; the small speaker is `textDisabled` at the minimum (B8-SCR-073). */
const SpinnerSteps: Component<SpinnerStepsProps> = (props) => {
  const middle = (): number => props.box.top + props.box.height / 2;
  const smallColour = (): string =>
    atMinimum(props.values, props.control.id) && !props.editing
      ? SCREEN_THEME.textDisabled
      : props.colour;
  const inset = SPINNER_TRIANGLE.inset;
  const right = (): number => props.box.left + props.box.width - inset;
  return (
    <Show
      when={props.control.kind === "volume"}
      fallback={
        <>
          <Triangle
            testId="spinner-down"
            x={props.box.left + inset}
            y={middle() - SPINNER_TRIANGLE.height / 2}
            width={SPINNER_TRIANGLE.width}
            height={SPINNER_TRIANGLE.height}
            direction="down"
            colour={props.colour}
          />
          <Triangle
            testId="spinner-up"
            x={right() - SPINNER_TRIANGLE.width}
            y={middle() - SPINNER_TRIANGLE.height / 2}
            width={SPINNER_TRIANGLE.width}
            height={SPINNER_TRIANGLE.height}
            direction="up"
            colour={props.colour}
          />
        </>
      }
    >
      <Speaker
        testId="speaker-small"
        x={props.box.left + inset}
        y={middle() - SPEAKER_SMALL_PX / 2}
        size={SPEAKER_SMALL_PX}
        colour={smallColour()}
      />
      <Speaker
        testId="speaker-large"
        x={right() - SPEAKER_LARGE_PX}
        y={middle() - SPEAKER_LARGE_PX / 2}
        size={SPEAKER_LARGE_PX}
        colour={props.colour}
      />
    </Show>
  );
};

/** A spinner or volume spinner: a field filled like a button (an outline only when disabled) with a step at each side and the value centred; in the edit state `editFill` with `editText` (B8-SCR-073, B8-SCR-075, B8-SCR-085). */
export const SpinnerView: Component<ValueViewProps<ChoiceControl>> = (props) => {
  const colour = (): string =>
    props.editing ? SCREEN_THEME.editText : textColour(props.control.enabled);
  return (
    <>
      <Show
        when={props.editing}
        fallback={<ButtonBody box={props.box} enabled={props.control.enabled} active={false} />}
      >
        <rect
          data-testid="spinner-field"
          x={props.box.left}
          y={props.box.top}
          width={props.box.width}
          height={props.box.height}
          fill={SCREEN_THEME.editFill}
        />
      </Show>
      <SpinnerSteps {...props} colour={colour()} />
      <ScreenText
        typeClass="button"
        anchor="middle"
        x={props.box.left + props.box.width / 2}
        y={baselineOf(centredCapTop(props.box, TYPE_CLASSES.button.capPx), "button")}
        fill={colour()}
        testId="spinner-value"
      >
        {currentChoice(props.i18n, props.control.choices, props.values, props.control.id)}
      </ScreenText>
    </>
  );
};

/** Whether a check box is ticked or a radio button is selected, from the panel values. */
function isOn(control: CheckboxControl | RadioControl, values: PanelValues): boolean {
  return control.kind === "radio"
    ? values.numbers.get(control.group) === control.option
    : values.numbers.get(control.id) === 1;
}

/** A check box or a radio button: the mark at +8 inside a button, the label right of it, in two lines 25 px apart when it has an explicit break (B8-SCR-073). */
export const MarkView: Component<ControlViewProps<CheckboxControl | RadioControl>> = (props) => (
  <>
    <ButtonBody
      box={props.box}
      enabled={props.control.enabled}
      active={props.values.active.has(props.control.id)}
    />
    <Mark
      x={props.box.left + MARK_LEFT}
      y={props.box.top + (props.box.height - MARK_SIZE) / 2}
      kind={props.control.kind}
      on={isOn(props.control, props.values)}
      colour={textColour(props.control.enabled)}
    />
    <Show when={props.control.labelKey}>
      {(key) => (
        <Label
          lines={plainText(props.i18n, key()).split(LABEL_BREAK)}
          typeClass="button"
          anchor="start"
          x={props.box.left + MARK_LEFT + MARK_SIZE + MARK_LABEL_GAP}
          top={props.box.top}
          height={props.box.height}
          pitch={BUTTON_LABEL_PITCH_PX}
          fill={textColour(props.control.enabled)}
          testId="control-label"
        />
      )}
    </Show>
  </>
);
