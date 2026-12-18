import { Match, Show, Switch } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { plainText } from "../plain-text.js";
import { AUDIO_BELL } from "./alarm-panel-layout.js";
import { BandView, BarView, ScaleView, TextView } from "./AlarmPanelViews.js";
import { AsteriskGlyph } from "./ControlIcons.js";
import { LABEL_BREAK, centredCapTops } from "./label-lines.js";
import { Label } from "./Label.js";
import { textColour } from "./panel-control-support.js";
import {
  ASTERISK_ICON,
  CONTROL_HEIGHT,
  FIELD_SYMBOL_GAP_PX,
  LABEL_GAP_PX,
  FIELD_LABEL_PITCH_PX,
  controlBox,
} from "./panel-layout.js";
import { ButtonView, SelectionView } from "./PanelButtons.js";
import { ListView, MarkView, SpinnerView } from "./PanelFields.js";
import { BellSymbol, HeartSymbol } from "./Symbols.js";
import { SCREEN_THEME } from "./theme.js";
import { HEART } from "./window-layout.js";

import type {
  BandControl,
  BarControl,
  ButtonControl,
  CheckboxControl,
  ChoiceControl,
  ControlDefinition,
  PanelValues,
  RadioControl,
  ScaleControl,
  SelectionControl,
  TextControl,
} from "../menus/menu-definition.js";
import type { ScreenBox } from "./layout.js";
import type { Component } from "solid-js";

/** Props of {@link PanelControl}. */
export interface PanelControlProps {
  readonly control: ControlDefinition;
  /** The rows of tabs of the page, which place the control (B8-SCR-071). */
  readonly tabRows: number;
  readonly values: PanelValues;
  /** Whether a drop-down list of this control is open (B8-SCR-086). */
  readonly listOpen: boolean;
  /** Whether this spinner is in the edit state (B8-SCR-085). */
  readonly editing: boolean;
  /** Whether the control has the focus; the outline itself is drawn by the panel (B8-SCR-079). */
  readonly focused: boolean;
  /** The table row that has the focus, whose band is filled (B8-ALM-181); `undefined` for none. */
  readonly highlightedRow?: string | undefined;
  /** The colour of the field label when it is not the one of the control, for an unset required field (B8-L12-024); `undefined` for the default. */
  readonly labelColour?: string | undefined;
  /** The box of the control when it does not stand on the grid of the menu panel: the keys and fields of the 12-lead view (B8-L12-005, OQ-1488). */
  readonly box?: ScreenBox | undefined;
  readonly i18n: Translator;
}

/** What every control view gets besides the control itself. */
interface CommonProps {
  readonly box: ScreenBox;
  readonly values: PanelValues;
  readonly i18n: Translator;
}

/** Props of {@link FieldLabel}. */
interface FieldLabelProps {
  readonly text: string;
  readonly box: ScreenBox;
  readonly enabled: boolean;
  readonly colour?: string | undefined;
  /** The right edge of the label, from the left edge of the box. */
  readonly right: number;
  /** The height the block of lines is centred in: the box, or the top 58 px of a selection key. */
  readonly height: number;
}

/** The field label of a list, spinner or volume spinner: right-aligned 6 px left of the control, up to two lines 28 px apart centred on it (B8-SCR-072). */
const FieldLabel: Component<FieldLabelProps> = (props) => (
  <Label
    lines={props.text.split(LABEL_BREAK)}
    typeClass="field"
    anchor="end"
    x={props.box.left - props.right}
    top={props.box.top}
    height={props.height}
    pitch={FIELD_LABEL_PITCH_PX}
    fill={props.colour ?? textColour(props.enabled)}
    testId="field-label"
  />
);

function buttonOf(control: ControlDefinition): ButtonControl | undefined {
  return control.kind === "button" ? control : undefined;
}

function selectionOf(control: ControlDefinition): SelectionControl | undefined {
  return control.kind === "selection" ? control : undefined;
}

function listOf(control: ControlDefinition): ChoiceControl | undefined {
  return control.kind === "list" ? control : undefined;
}

function spinnerOf(control: ControlDefinition): ChoiceControl | undefined {
  return control.kind === "spinner" || control.kind === "volume" ? control : undefined;
}

function barOf(control: ControlDefinition): BarControl | undefined {
  return control.kind === "bar" ? control : undefined;
}

function scaleOf(control: ControlDefinition): ScaleControl | undefined {
  return control.kind === "scale" ? control : undefined;
}

function textOf(control: ControlDefinition): TextControl | undefined {
  return control.kind === "text" ? control : undefined;
}

function bandOf(control: ControlDefinition): BandControl | undefined {
  return control.kind === "band" ? control : undefined;
}

function markOf(control: ControlDefinition): CheckboxControl | RadioControl | undefined {
  return control.kind === "checkbox" || control.kind === "radio" ? control : undefined;
}

/** The field label text of a control that has one: a list, a spinner, or the heading of a radio group or a selection key. */
function fieldLabelOf(control: ControlDefinition, i18n: Translator): string | undefined {
  const key =
    control.kind === "radio" || control.kind === "selection"
      ? control.heading
      : (listOf(control) ?? spinnerOf(control))?.labelKey;
  return key === undefined ? undefined : plainText(i18n, key);
}

/** The symbol of a list or volume spinner: the heart right of `Beat Source` (B8-ECG-051, OQ-1435), the pale asterisk after the label of `Cuff Size` (B8-NBP-070, OQ-1451) and the bell left of an alarm volume spinner (B8-ALM-169). */
function symbolOf(control: ControlDefinition): ChoiceControl["symbol"] {
  return (listOf(control) ?? spinnerOf(control))?.symbol;
}

/** How far left of the control the right edge of its field label stands: 6 px, or the gap the control names (B8-ALM-169), plus the room of the asterisk that follows the label (B8-NBP-070). */
function labelRightOf(control: ControlDefinition): number {
  const gap = (listOf(control) ?? spinnerOf(control))?.labelGap ?? LABEL_GAP_PX;
  return gap + (symbolOf(control) === "asterisk" ? ASTERISK_ICON.gap + ASTERISK_ICON.width : 0);
}

/** The height a field label is centred in: the box, but only the top 58 px of a selection key (B8-SCR-073). */
function labelHeightOf(control: ControlDefinition, box: ScreenBox): number {
  return control.kind === "selection" ? CONTROL_HEIGHT : box.height;
}

/** Props of {@link ControlBody}. */
interface ControlBodyProps extends PanelControlProps {
  readonly box: ScreenBox;
}

/** The view of a control by its kind: what is inside its box. */
const ControlBody: Component<ControlBodyProps> = (props) => {
  const common = (): CommonProps => ({ box: props.box, values: props.values, i18n: props.i18n });
  return (
    <Switch>
      <Match when={buttonOf(props.control)}>
        {(control) => <ButtonView control={control()} {...common()} />}
      </Match>
      <Match when={selectionOf(props.control)}>
        {(control) => <SelectionView control={control()} {...common()} />}
      </Match>
      <Match when={listOf(props.control)}>
        {(control) => (
          <ListView control={control()} {...common()} listOpen={props.listOpen} editing={false} />
        )}
      </Match>
      <Match when={spinnerOf(props.control)}>
        {(control) => (
          <SpinnerView control={control()} {...common()} listOpen={false} editing={props.editing} />
        )}
      </Match>
      <Match when={markOf(props.control)}>
        {(control) => <MarkView control={control()} {...common()} />}
      </Match>
      <Match when={barOf(props.control)}>
        {(control) => <BarView control={control()} {...common()} />}
      </Match>
      <Match when={scaleOf(props.control)}>
        {(control) => <ScaleView control={control()} {...common()} />}
      </Match>
      <Match when={textOf(props.control)}>
        {(control) => <TextView control={control()} {...common()} />}
      </Match>
      <Match when={bandOf(props.control)}>
        {(control) => (
          <BandView control={control()} box={props.box} highlighted={props.highlightedRow} />
        )}
      </Match>
    </Switch>
  );
};

/** Props of {@link ControlSymbolView}. */
interface ControlSymbolViewProps {
  readonly control: ControlDefinition;
  readonly box: ScreenBox;
  readonly i18n: Translator;
}

/** The cap top of the last line of the field label of a control (the asterisk stands at it). */
function lastCapTop(control: ControlDefinition, box: ScreenBox, i18n: Translator): number {
  const lines = (fieldLabelOf(control, i18n) ?? "").split(LABEL_BREAK);
  const tops = centredCapTops(
    lines.length,
    box.top,
    labelHeightOf(control, box),
    FIELD_LABEL_PITCH_PX,
    "field",
  );
  return tops.at(-1) ?? box.top;
}

/** The symbol of a field: the pale asterisk after the label, the bell left of an alarm volume spinner or the heart right of the field (B8-NBP-070, B8-ALM-169, B8-ECG-051). */
const ControlSymbolView: Component<ControlSymbolViewProps> = (props) => (
  <>
    <Show when={symbolOf(props.control) === "asterisk"}>
      <AsteriskGlyph
        x={props.box.left - labelRightOf(props.control) + ASTERISK_ICON.gap}
        y={lastCapTop(props.control, props.box, props.i18n)}
        colour={SCREEN_THEME.menuAsterisk}
      />
    </Show>
    <Show when={symbolOf(props.control) === "bell" || symbolOf(props.control) === "bellLow"}>
      <BellSymbol
        x={props.box.left - AUDIO_BELL.centreOffset - AUDIO_BELL.width / 2}
        y={props.box.top + Math.round((props.box.height - AUDIO_BELL.height) / 2)}
        colour={
          symbolOf(props.control) === "bellLow" ? SCREEN_THEME.alarmLowFill : SCREEN_THEME.menuText
        }
        testId="control-bell"
      />
    </Show>
    <Show when={symbolOf(props.control) === "heart"}>
      <HeartSymbol
        x={props.box.left + props.box.width + FIELD_SYMBOL_GAP_PX}
        y={props.box.top + Math.round((props.box.height - HEART.height) / 2)}
        colour={SCREEN_THEME.menuText}
        testId="control-heart"
      />
    </Show>
  </>
);

/**
 * One control of a page (B8-SCR-071 to B8-SCR-075, B8-ALM-162 to B8-ALM-185): a button, selection
 * key, drop-down list, spinner, volume spinner, check box, radio button, bar, scale, text or band
 * with its field label. It draws what the panel state and the values say and takes no input itself
 * (UI-41).
 */
export const PanelControl: Component<PanelControlProps> = (props) => {
  const box = (): ScreenBox => props.box ?? controlBox(props.control, props.tabRows);
  return (
    <g
      data-testid="panel-control"
      data-id={props.control.id}
      data-kind={props.control.kind}
      data-enabled={props.control.enabled}
      data-active={props.values.active.has(props.control.id)}
      data-focused={props.focused}
    >
      <Show when={fieldLabelOf(props.control, props.i18n)}>
        {(text) => (
          <FieldLabel
            text={text()}
            box={box()}
            enabled={props.control.enabled}
            colour={props.labelColour}
            right={labelRightOf(props.control)}
            height={labelHeightOf(props.control, box())}
          />
        )}
      </Show>
      <ControlBody {...props} box={box()} />
      <ControlSymbolView control={props.control} box={box()} i18n={props.i18n} />
    </g>
  );
};
