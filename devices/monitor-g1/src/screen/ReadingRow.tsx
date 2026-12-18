import type { FrameScheduler } from "@openresus/device-sdk/sweep";

import { NumberedLine } from "./NumberedLine.js";
import { classes, regionAttributes } from "./regions.js";
import styles from "./Screen.module.css";
import { TraceSweep } from "./TraceSweep.js";

import type { MachineContext } from "../machine/index.js";
import type { RegionName, StageLayout } from "./layout-model.js";
import type { TraceKind } from "./trace-config.js";
import type { Component } from "solid-js";

/** The regions of one reading row (a row of the SpO2 or CO2 table). */
export interface ReadingRegions {
  readonly row: RegionName;
  readonly name: RegionName;
  readonly trace: RegionName;
  readonly label: RegionName;
  readonly number: RegionName;
  readonly line: RegionName;
}

/** The regions of the SpO2 row (G1-STG-022, G1-STG-032). */
export const SPO2_REGIONS: ReadingRegions = {
  row: "spo2.row",
  name: "spo2.name",
  trace: "spo2.trace",
  label: "spo2.label",
  number: "spo2.number",
  line: "spo2.pulse",
};

/** The regions of the CO2 row (G1-STG-023, G1-STG-033). */
export const CO2_REGIONS: ReadingRegions = {
  row: "co2.row",
  name: "co2.name",
  trace: "co2.trace",
  label: "co2.label",
  number: "co2.number",
  line: "co2.resp",
};

/** Props of {@link ReadingRow}. */
export interface ReadingRowProps {
  readonly layout: StageLayout;
  readonly regions: ReadingRegions;
  /** The colour class of the row: `spo2` or `co2`. */
  readonly tone: "spo2" | "co2";
  readonly title: string;
  readonly label: string;
  /** The number of the value block; `–` when the vital is missing. */
  readonly number: string;
  /** The whole text of the line under the number, and the number inside it. */
  readonly line: string;
  readonly lineValue: string;
  /** The wave of the band: the pleth of the SpO2 row or the capnogram of the CO2 row. */
  readonly wave: Exclude<TraceKind, "ecg">;
  /** The context of the machine: the clock and the patient the sweep draws. */
  readonly context: MachineContext;
  /** Frame trigger of the sweep; the display refresh by default. */
  readonly scheduler?: FrameScheduler | undefined;
}

/**
 * A row with a name, the band of a trace (a sweep, or a dashed baseline) and a value block of a
 * label, a number and a line under it: the SpO2 row with the pulse and the CO2 row with the
 * breathing rate. It draws what it is given and decides nothing (UI-41).
 */
export const ReadingRow: Component<ReadingRowProps> = (props) => {
  return (
    <div class={styles["card"]} {...regionAttributes(props.layout, props.regions.row)}>
      <span
        class={classes(styles["name"], styles[props.tone])}
        {...regionAttributes(props.layout, props.regions.name, props.regions.row)}
      >
        {props.title}
      </span>
      <TraceSweep
        layout={props.layout}
        kind={props.wave}
        band={props.regions.trace}
        row={props.regions.row}
        context={props.context}
        scheduler={props.scheduler}
      />
      <span
        class={styles["label"]}
        {...regionAttributes(props.layout, props.regions.label, props.regions.row)}
      >
        {props.label}
      </span>
      <span
        class={classes(styles["number"], styles["numberVital"], styles[props.tone])}
        {...regionAttributes(props.layout, props.regions.number, props.regions.row)}
      >
        {props.number}
      </span>
      <span
        class={classes(styles["line"], styles[props.tone])}
        {...regionAttributes(props.layout, props.regions.line, props.regions.row)}
      >
        <NumberedLine text={props.line} value={props.lineValue} />
      </span>
    </div>
  );
};
