import { For } from "solid-js";

import { readingsOf } from "../machine/index.js";
import controls from "./Controls.module.css";
import { boundsOf, placementOf } from "./placement.js";
import { classes, regionAttributes } from "./regions.js";
import { wholeNumberText } from "./screen-texts.js";
import styles from "./Screen.module.css";
import { createSyncMarkers } from "./sync-markers.js";
import { TraceSweep } from "./TraceSweep.js";

import type { EcgSource } from "../machine/index.js";
import type { RegionName } from "./layout-model.js";
import type { ScreenPartProps } from "./screen-props.js";
import type { Component } from "solid-js";

/** One lead button: the source it selects, its region and its label (G1-ECG-001). */
interface LeadButton {
  readonly source: EcgSource;
  readonly region: RegionName;
}

/** The two lead buttons in the order of the screen: `Pads` and `II` (G1-ECG-001). */
const LEADS: readonly LeadButton[] = [
  { source: "pads", region: "ecg.leadPads" },
  { source: "ii", region: "ecg.leadII" },
];

/**
 * The ECG row (G1-STG-021, G1-STG-031): the name, the group of the two lead buttons, the sweep of the
 * source in use (G1-ECG-005) or its dashed baseline (G1-ECG-006) with the sync markers while SYNC is
 * on (G1-SYN-003), and the value block `HR /min`.
 */
export const EcgRow: Component<ScreenPartProps> = (props) => {
  const regions = (): ScreenPartProps["layout"]["regions"] => props.layout.regions;
  const group = (): ReturnType<typeof boundsOf> =>
    boundsOf(regions()["ecg.leadPads"], regions()["ecg.leadII"]);
  const markers = createSyncMarkers(() => props.context);
  const labelOf = (source: EcgSource): string =>
    source === "pads"
      ? props.i18n.t("device.monitorG1.ecg.lead.pads")
      : props.i18n.t("device.monitorG1.ecg.lead.ii");
  return (
    <div class={styles["card"]} {...regionAttributes(props.layout, "ecg.row")}>
      <span
        class={classes(styles["name"], styles["ecg"])}
        {...regionAttributes(props.layout, "ecg.name", "ecg.row")}
      >
        {props.i18n.t("device.monitorG1.ecg.title")}
      </span>
      <div
        role="group"
        aria-label={props.i18n.t("device.monitorG1.ecg.leads")}
        class={styles["box"]}
        style={placementOf(group(), regions()["ecg.row"])}
      >
        <For each={LEADS}>
          {(lead) => (
            <button
              type="button"
              class={controls["lead"]}
              aria-pressed={props.context.ecgSource === lead.source}
              {...regionAttributes(props.layout, lead.region, group())}
              onClick={() => {
                props.send({ type: "lead.select", source: lead.source });
              }}
            >
              {labelOf(lead.source)}
            </button>
          )}
        </For>
      </div>
      <TraceSweep
        layout={props.layout}
        kind="ecg"
        band="ecg.trace"
        row="ecg.row"
        context={props.context}
        scheduler={props.scheduler}
        markers={markers()}
      />
      <span class={styles["label"]} {...regionAttributes(props.layout, "ecg.label", "ecg.row")}>
        {props.i18n.t("device.monitorG1.ecg.rateLabel")}
      </span>
      <span
        class={classes(styles["number"], styles["numberEcg"], styles["ecg"])}
        {...regionAttributes(props.layout, "ecg.number", "ecg.row")}
      >
        {wholeNumberText(readingsOf(props.context).hr)}
      </span>
    </div>
  );
};
