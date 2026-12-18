import { useTranslator } from "../../i18n/translator-context.js";
import { ChoiceGroup } from "../../ui/ChoiceGroup.js";
import { DisclosureToggle } from "../../ui/Disclosure.js";
import { DeskModeSchema } from "../shell/desk-mode.js";
import { ChangeTimeSelect } from "./ChangeTimeSelect.js";
import styles from "./desk.module.css";

import type { DeskMode } from "../shell/desk-mode.js";
import type { ChangeTimeMs } from "./change-time.js";
import type { Component } from "solid-js";

/** Props of {@link DeskHeader}. */
export interface DeskHeaderProps {
  /** How a change of a numeric vital goes out (MX-53). */
  readonly mode: DeskMode;
  /** The mode was chosen. */
  readonly onMode: (mode: DeskMode) => void;
  readonly changeTime: ChangeTimeMs;
  /** The panel is not joined or a command is in flight: the select is disabled (MX-49). */
  readonly disabled: boolean;
  readonly onChangeTime: (value: ChangeTimeMs) => void;
  readonly advancedOpen: boolean;
  /** The id of the region "Advanced" opens. */
  readonly regionId: string;
  readonly onToggleAdvanced: (open: boolean) => void;
}

/**
 * The header row of the desk (MX-38, MX-53): the title "Vital signs", the mode "Immediate | Prepare
 * and send", "Change over" and "Advanced".
 */
export const DeskHeader: Component<DeskHeaderProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["head"]}>
      <h2 class={styles["title"]}>{t("controlPanel.patient.vitalsCard")}</h2>
      <div class={styles["headControls"]}>
        <div class={styles["mode"]}>
          <ChoiceGroup
            label={t("controlPanel.patient.modeLabel")}
            labelHidden
            options={[
              { value: "now", label: t("controlPanel.patient.modeNow") },
              { value: "prepare", label: t("controlPanel.patient.modePrepare") },
            ]}
            value={props.mode}
            columns={2}
            columnsSplit={2}
            compact
            onChange={(value) => {
              const mode = DeskModeSchema.safeParse(value);
              if (mode.success) {
                props.onMode(mode.data);
              }
            }}
          />
        </div>
        <ChangeTimeSelect
          changeTime={props.changeTime}
          disabled={props.disabled}
          onChangeTime={props.onChangeTime}
        />
        <DisclosureToggle
          label={t("controlPanel.patient.advanced")}
          open={props.advancedOpen}
          regionId={props.regionId}
          onToggle={props.onToggleAdvanced}
        />
      </div>
    </div>
  );
};
