import { readingsOf } from "../machine/index.js";
import { EcgRow } from "./EcgRow.js";
import { NibpRow } from "./NibpRow.js";
import { CO2_REGIONS, ReadingRow, SPO2_REGIONS } from "./ReadingRow.js";
import { wholeNumberText } from "./screen-texts.js";

import type { ScreenPartProps } from "./screen-props.js";
import type { Component } from "solid-js";

/**
 * The four vital rows in the order ECG, SpO2, CO2, NIBP (G1-STG-015, G1-STG-017): always visible,
 * the value block right of the trace band. The numbers come from the latest patient snapshot and
 * read `–` while a vital or its source is missing (G1-PLT-002, G1-SCR-036); the bands
 * sweep the waves of the available sources and draw a dashed baseline for the others.
 */
export const VitalRows: Component<ScreenPartProps> = (props) => {
  const readings = (): ReturnType<typeof readingsOf> => readingsOf(props.context);
  const pulse = (): string => wholeNumberText(readings().pulse);
  const resp = (): string => wholeNumberText(readings().rr);
  return (
    <>
      <EcgRow {...props} />
      <ReadingRow
        layout={props.layout}
        regions={SPO2_REGIONS}
        tone="spo2"
        title={props.i18n.t("device.monitorG1.spo2.title")}
        label={props.i18n.t("device.monitorG1.spo2.label")}
        number={wholeNumberText(readings().spo2)}
        line={props.i18n.t("device.monitorG1.spo2.pulse", { value: pulse() })}
        lineValue={pulse()}
        wave="pleth"
        context={props.context}
        scheduler={props.scheduler}
      />
      <ReadingRow
        layout={props.layout}
        regions={CO2_REGIONS}
        tone="co2"
        title={props.i18n.t("device.monitorG1.co2.title")}
        label={props.i18n.t("device.monitorG1.co2.label")}
        number={wholeNumberText(readings().etco2)}
        line={props.i18n.t("device.monitorG1.co2.resp", { value: resp() })}
        lineValue={resp()}
        wave="capnogram"
        context={props.context}
        scheduler={props.scheduler}
      />
      <NibpRow {...props} />
    </>
  );
};
