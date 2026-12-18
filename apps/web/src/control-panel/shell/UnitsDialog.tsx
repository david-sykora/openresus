import { For } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { useTranslator } from "../../i18n/translator-context.js";
import { Dialog } from "../../ui/Dialog.js";
import { SegmentedControl } from "../../ui/SegmentedControl.js";
import { unitChange, unitOptions } from "./unit-options.js";
import styles from "./units-dialog.module.css";
import { useUnits } from "./units-store.js";

import type { UnitOption } from "./unit-options.js";
import type { Units } from "./units-store.js";
import type { Component } from "solid-js";

/** Props of {@link UnitsDialog}. */
export interface UnitsDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

/** One row of the dialog: which unit it sets and the texts around the control. */
interface UnitRow {
  readonly id: keyof Units;
  readonly name: string;
  readonly caption: string;
  readonly options: readonly UnitOption[];
}

/** The three rows of the dialog, in the words of the catalogue. */
function unitRows(t: Translator["t"]): readonly UnitRow[] {
  return [
    {
      id: "etco2",
      name: t("controlPanel.shell.unitsEtco2"),
      caption: t("controlPanel.shell.unitsEtco2Caption"),
      options: unitOptions(t, "etco2"),
    },
    {
      id: "temperature",
      name: t("controlPanel.shell.unitsTemperature"),
      caption: t("controlPanel.shell.unitsTemperatureCaption"),
      options: unitOptions(t, "temperature"),
    },
    {
      id: "bloodPressure",
      name: t("controlPanel.shell.unitsPressure"),
      caption: t("controlPanel.shell.unitsPressureCaption"),
      options: unitOptions(t, "bloodPressure"),
    },
  ];
}

/**
 * "Units" (PV-10): EtCO2, body temperature and blood pressure, each with a segmented control
 * right-aligned in a row between hairlines. The choice is kept in this browser and shows at once in
 * every row of the panel; the monitor's own units come from its profile.
 */
export const UnitsDialog: Component<UnitsDialogProps> = (props) => {
  const { t } = useTranslator();
  const store = useUnits();
  const rows = (): readonly UnitRow[] => unitRows(t);
  return (
    <Dialog
      open={props.open}
      title={t("controlPanel.shell.units")}
      titleId="control-units-title"
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.onClose}
    >
      <ul class={styles["rows"]}>
        <For each={rows()}>
          {(row) => (
            <li class={styles["row"]}>
              <div class={styles["text"]}>
                <span class={styles["name"]}>{row.name}</span>
                <span class={styles["caption"]}>{row.caption}</span>
              </div>
              <SegmentedControl
                label={row.name}
                labelHidden
                value={store.units()[row.id]}
                options={row.options}
                onChange={(value) => {
                  store.update(unitChange(row.id, value));
                }}
              />
            </li>
          )}
        </For>
      </ul>
      <p class={styles["note"]}>{t("controlPanel.shell.unitsNote")}</p>
    </Dialog>
  );
};
