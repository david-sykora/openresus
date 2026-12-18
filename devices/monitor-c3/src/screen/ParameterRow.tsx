import { For } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { countdownText } from "../nibp/nibp-text.js";
import { plainText } from "../plain-text.js";
import { fieldTextLines } from "./area-texts.js";
import { PARAMETER_FIELD_IDS, fieldRect } from "./geometry.js";
import { parameterValueText } from "./parameter-values.js";
import { ParameterField } from "./ParameterField.js";

import type { NibpFieldView } from "./NibpFieldValue.js";
import type { ParameterView } from "./parameter-view.js";
import type { ScreenModel } from "./screen-model.js";
import type { AlarmSymbolKind } from "./symbols/AlarmSymbols.js";
import type { Component } from "solid-js";

/** Props of {@link ParameterRow}. */
export interface ParameterRowProps {
  readonly model: ScreenModel;
  readonly i18n: Translator;
  readonly parameters: readonly ParameterView[];
}

/** The alarm slot of a field: the crossed bell, the hourglass while the oximeter calibrates, the clock in the NIBP interval mode (C3-ALM-002, C3-ALM-004, C3-NBP-016). */
function symbolOf(view: ParameterView, model: ScreenModel): AlarmSymbolKind {
  if (view.field === "parameter2" && model.channels().spo2.hourglass) {
    return "hourglass";
  }
  const nibp = model.nibp();
  return view.field === "parameter4" && nibp.interval !== undefined && nibp.clockShown
    ? "clock"
    : "bellOff";
}

/** What the NIBP field shows now (C3-NBP-018, C3-NBP-016, C3-NBP-024). */
function nibpFieldViewOf(model: ScreenModel, i18n: Translator): NibpFieldView {
  const nibp = model.nibp();
  return {
    result: nibp.shown,
    countdown: nibp.interval === undefined ? undefined : countdownText(nibp.interval.countdownSec),
    rWave: nibp.rWave ? plainText(i18n, "device.monitorC3.nibp.rWave") : undefined,
  };
}

/**
 * The five parameter fields in one row (C3-SCR-018, C3-SCR-076): always all five, with the alarm-off
 * look in every one (C3-ALM-002) and the hourglass in the SpO2 field while the oximeter calibrates
 * (C3-ALM-004), the clock in the NIBP field in the interval mode (C3-NBP-016). The values come from
 * the monitoring channels and the NIBP (04); a field without a value shows its no-value look, and
 * an area can supply a text in the value position.
 */
export const ParameterRow: Component<ParameterRowProps> = (props) => (
  <For each={props.parameters}>
    {(view, index) => (
      <ParameterField
        view={view}
        rect={fieldRect(PARAMETER_FIELD_IDS.at(index()) ?? "parameter1")}
        palette={props.model.palette()}
        highlighted={props.model.highlightedField() === view.field}
        symbol={symbolOf(view, props.model)}
        nibp={view.field === "parameter4" ? nibpFieldViewOf(props.model, props.i18n) : undefined}
        value={parameterValueText(view.field, props.model.channels(), props.i18n)}
        barShare={view.field === "parameter2" ? props.model.channels().spo2.bar : undefined}
        valueLines={fieldTextLines(
          props.model.hooks(),
          props.model.view(),
          view.field,
          "valuePosition",
          props.i18n,
        )}
      />
    )}
  </For>
);
