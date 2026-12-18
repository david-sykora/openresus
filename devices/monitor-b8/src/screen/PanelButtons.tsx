import { Show } from "solid-js";

import { plainText } from "../plain-text.js";
import { ControlIconGlyph } from "./ControlIcons.js";
import { labelLines } from "./label-lines.js";
import { Label } from "./Label.js";
import { currentChoice, textColour } from "./panel-control-support.js";
import {
  BUTTON_LABEL_PITCH_PX,
  CHEVRON_LABEL_SHIFT_PX,
  DISABLED_OUTLINE_PX,
  CUFF_ICON,
  NEXT_PAGE_TRIANGLE,
  PERSON_ICON,
  SELECTION_BAR,
  SELECTION_LINE,
  STOPWATCH_ICON,
  buttonLabelWidth,
} from "./panel-layout.js";
import { Chevron, Triangle } from "./PanelSymbols.js";
import { BoxOutline } from "./Symbols.js";
import { SCREEN_THEME } from "./theme.js";

import type { ButtonControl, ControlIcon, SelectionControl } from "../menus/menu-definition.js";
import type { ScreenBox } from "./layout.js";
import type { ControlViewProps } from "./panel-control-support.js";
import type { Component } from "solid-js";

/** Props of {@link ButtonBody}. */
export interface ButtonBodyProps {
  readonly box: ScreenBox;
  readonly enabled: boolean;
  /** Whether the function of the control is running (B8-SCR-074). */
  readonly active: boolean;
}

/** The body of a button-like control: `buttonFill`, `buttonActive` while its function runs, and a 1 px outline with no fill when disabled (B8-SCR-074, B8-SCR-075). */
export const ButtonBody: Component<ButtonBodyProps> = (props) => (
  <Show
    when={props.enabled}
    fallback={
      <BoxOutline box={props.box} colour={SCREEN_THEME.buttonFill} width={DISABLED_OUTLINE_PX} />
    }
  >
    <rect
      data-testid="control-body"
      x={props.box.left}
      y={props.box.top}
      width={props.box.width}
      height={props.box.height}
      fill={props.active ? SCREEN_THEME.buttonActive : SCREEN_THEME.buttonFill}
    />
  </Show>
);

/** How far left of its button an icon stands and how high it is. */
interface IconPlace {
  readonly offset: number;
  readonly height: number;
}

/** The offset and height of an icon left of a button: the person and the cuff stand 37 px left of it, centred on its height (B8-SCR-072, OQ-1451). */
function iconSizeOf(icon: ControlIcon): IconPlace {
  return icon === "cuff" ? CUFF_ICON : PERSON_ICON;
}

/** The `x` the label of a button is centred on: the middle of the button, 9 px further left when it has a chevron (B8-SCR-073). */
function labelCentre(box: ScreenBox, chevron: boolean): number {
  return box.left + box.width / 2 - (chevron ? CHEVRON_LABEL_SHIFT_PX : 0);
}

/** A button: its label centred in up to two lines 25 px apart, the chevron when it opens a menu, a small icon left of it (B8-SCR-072, B8-SCR-073). */
export const ButtonView: Component<ControlViewProps<ButtonControl>> = (props) => {
  const colour = (): string => textColour(props.control.enabled);
  const lines = (): readonly string[] =>
    props.control.labelKey === undefined
      ? []
      : labelLines(
          plainText(props.i18n, props.control.labelKey),
          "button",
          buttonLabelWidth(props.box.width, props.control.chevron),
        );
  return (
    <>
      <ButtonBody
        box={props.box}
        enabled={props.control.enabled}
        active={props.values.active.has(props.control.id)}
      />
      <Label
        lines={lines()}
        typeClass="button"
        anchor="middle"
        x={labelCentre(props.box, props.control.chevron)}
        top={props.box.top}
        height={props.box.height}
        pitch={BUTTON_LABEL_PITCH_PX}
        fill={colour()}
        testId="control-label"
      />
      <Show when={props.control.glyph === "next"}>
        <Triangle
          testId="next-page-triangle"
          x={props.box.left + (props.box.width - NEXT_PAGE_TRIANGLE.width) / 2}
          y={props.box.top + (props.box.height - NEXT_PAGE_TRIANGLE.height) / 2}
          width={NEXT_PAGE_TRIANGLE.width}
          height={NEXT_PAGE_TRIANGLE.height}
          direction="right"
          colour={colour()}
        />
      </Show>
      <Show when={props.control.chevron}>
        <Chevron
          right={props.box.left + props.box.width}
          middle={props.box.top + props.box.height / 2}
          colour={colour()}
        />
      </Show>
      <Show when={props.control.icon}>
        {(icon) => (
          <ControlIconGlyph
            icon={icon()}
            x={props.box.left - iconSizeOf(icon()).offset}
            y={props.box.top + (props.box.height - iconSizeOf(icon()).height) / 2}
            colour={SCREEN_THEME.menuText}
          />
        )}
      </Show>
    </>
  );
};

/** Props of {@link SelectionBar}. */
interface SelectionBarProps {
  readonly box: ScreenBox;
  readonly fill: number;
}

/** The progress bar inside the NIBP Auto key: a 2 px white outline, filled from the left by the fraction (B8-NBP-012, OQ-1451). */
const SelectionBar: Component<SelectionBarProps> = (props) => {
  const left = (): number => props.box.left + SELECTION_BAR.inset;
  const width = (): number => props.box.width - 2 * SELECTION_BAR.inset;
  const top = (): number =>
    props.box.top + props.box.height - SELECTION_BAR.bottomInset - SELECTION_BAR.height;
  return (
    <g data-testid="selection-bar" data-fill={props.fill}>
      <rect
        x={left() + SELECTION_BAR.outline / 2}
        y={top() + SELECTION_BAR.outline / 2}
        width={width() - SELECTION_BAR.outline}
        height={SELECTION_BAR.height - SELECTION_BAR.outline}
        fill="none"
        stroke={SCREEN_THEME.menuText}
        stroke-width={SELECTION_BAR.outline}
      />
      <rect
        data-testid="selection-bar-fill"
        x={left() + SELECTION_BAR.outline}
        y={top() + SELECTION_BAR.outline}
        width={(width() - 2 * SELECTION_BAR.outline) * props.fill}
        height={SELECTION_BAR.height - 2 * SELECTION_BAR.outline}
        fill={SCREEN_THEME.menuText}
      />
    </g>
  );
};

/** Props of {@link SelectionIcon}. */
interface SelectionIconProps {
  readonly box: ScreenBox;
  readonly icon: ControlIcon;
}

/** The icon of a selection key: left of its field label, 80 px left of the key and 19 px below its top (B8-NBP-070, OQ-1451). */
const SelectionIcon: Component<SelectionIconProps> = (props) => (
  <ControlIconGlyph
    icon={props.icon}
    x={props.box.left - STOPWATCH_ICON.left}
    y={props.box.top + STOPWATCH_ICON.top}
    colour={SCREEN_THEME.menuText}
  />
);

/** The box of the state below the line of a selection key: down to the bar when it has one (B8-SCR-073, OQ-1451). */
function stateBoxOf(box: ScreenBox, hasBar: boolean): ScreenBox {
  const top = box.top + SELECTION_LINE.top + SELECTION_LINE.height;
  const bottom = hasBar
    ? box.top + box.height - SELECTION_BAR.bottomInset - SELECTION_BAR.height - SELECTION_BAR.gap
    : box.top + box.height;
  return { ...box, top, height: bottom - top };
}

/** A selection key: the label above a 2 px white line at 70 px inset 15 px, the current state below it, with a progress bar when the owner gives one; the icon stands left of its field label (B8-SCR-073, B8-NBP-012). */
export const SelectionView: Component<ControlViewProps<SelectionControl>> = (props) => {
  const colour = (): string => textColour(props.control.enabled);
  const fill = (): number | undefined => props.values.progress?.get(props.control.id);
  const state = (): ScreenBox => stateBoxOf(props.box, fill() !== undefined);
  return (
    <>
      <ButtonBody
        box={props.box}
        enabled={props.control.enabled}
        active={props.values.active.has(props.control.id)}
      />
      <Label
        lines={labelLines(plainText(props.i18n, props.control.labelKey), "button", props.box.width)}
        typeClass="button"
        anchor="middle"
        x={props.box.left + props.box.width / 2}
        top={props.box.top}
        height={SELECTION_LINE.top}
        pitch={BUTTON_LABEL_PITCH_PX}
        fill={colour()}
        testId="control-label"
      />
      <rect
        data-testid="selection-line"
        x={props.box.left + SELECTION_LINE.inset}
        y={props.box.top + SELECTION_LINE.top}
        width={props.box.width - 2 * SELECTION_LINE.inset}
        height={SELECTION_LINE.height}
        fill={colour()}
      />
      <Label
        lines={[currentChoice(props.i18n, props.control.choices, props.values, props.control.id)]}
        typeClass="button"
        anchor="middle"
        x={state().left + state().width / 2}
        top={state().top}
        height={state().height}
        pitch={BUTTON_LABEL_PITCH_PX}
        fill={colour()}
        testId="selection-state"
      />
      <Show when={fill()}>{(value) => <SelectionBar box={props.box} fill={value()} />}</Show>
      <Show when={props.control.icon}>
        {(icon) => <SelectionIcon box={props.box} icon={icon()} />}
      </Show>
    </>
  );
};
