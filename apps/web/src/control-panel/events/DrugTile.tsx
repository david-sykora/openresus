import { createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { useTextLocale } from "../../i18n/use-text-locale.js";
import { classNames } from "../../ui/class-names.js";
import { canRecordDose, doseLabel, recordDose, tallyText } from "./DrugSection.js";
import styles from "./event-sheet.module.css";

import type { DrugTileModel } from "./drug-tiles.js";
import type { EventSheetState } from "./use-event-sheet.js";
import type { Component } from "solid-js";

/** Props of {@link DrugTile}. */
export interface DrugTileProps {
  readonly tile: DrugTileModel;
  readonly state: EventSheetState;
  /** Called after the session accepted the entry. */
  readonly onRecorded: () => void;
}

/**
 * A drug with one dose: the name in bold, the dose under it and how often the drug was given. A
 * press records what the dose button of a drug row records (MD-04).
 */
export const DrugTile: Component<DrugTileProps> = (props) => {
  const { t } = useTranslator();
  const locale = useTextLocale();
  const dose = (): string => doseLabel(t, locale(), props.tile.dose);
  const [busy, setBusy] = createSignal(false);
  const tally = (): string =>
    tallyText(
      t,
      props.state.tally().find((row) => row.catalogueItemId === props.tile.item.id),
      props.state.startedAtMs(),
      props.state.pauses(),
      props.state.nowMs(),
    );
  return (
    <button
      type="button"
      class={classNames([styles["tile"], styles["drugTile"]])}
      aria-label={t("controlPanel.events.dose", { drug: props.tile.name, dose: dose() })}
      aria-busy={busy()}
      disabled={!canRecordDose(props.state, props.tile.item, props.tile.dose)}
      onClick={() => {
        setBusy(true);
        void recordDose(props.state, props.tile.item, props.tile.dose)
          .then((accepted) => {
            if (accepted) {
              props.onRecorded();
            }
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <span class={styles["tileName"]} data-analytics-mask="">
        {props.tile.name}
      </span>
      <span>{dose()}</span>
      <span class={styles["tileTime"]}>{tally()}</span>
    </button>
  );
};
