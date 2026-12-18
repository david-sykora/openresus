import { For, Show, createSignal } from "solid-js";

import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import type { Translator } from "@openresus/i18n";
import type { DeviceId, MonitorCapabilities, SetupProfileSummary } from "@openresus/protocol";

import { titleText } from "../../device-host/title-text.js";
import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Card } from "../../ui/Card.js";
import { Select } from "../../ui/Select.js";
import { profileSelectOptions } from "../settings/profile-options.js";
import { modeLabelOf } from "./device-labels.js";
import styles from "./device.module.css";
import { DeviceCardTitle } from "./DeviceCardTitle.js";
import { profileSummary, visibleChipIds } from "./profile-summary.js";
import { ProfileExplainerDialog } from "./ProfileExplainerDialog.js";

import type { ProfileLoad } from "../settings/load-profile.js";
import type { SummaryChipId, SummaryText, SummaryValues } from "./profile-summary.js";
import type { Component } from "solid-js";

/** Props of {@link ProfileCard}. */
export interface ProfileCardProps {
  /** The controlled device's name, muted in the head. */
  readonly deviceName: string;
  readonly model: DeviceId | undefined;
  /** What the session as a whole can do; the chips of what no monitor of it can do are left out (NT-07). */
  readonly capabilities: MonitorCapabilities;
  readonly definition: AnyDeviceDefinition | undefined;
  /** The profile in force: the device's own, else the session default of its model. */
  readonly profileId: string;
  readonly profiles: readonly SetupProfileSummary[];
  /** The values of that profile, once loaded. */
  readonly values: ProfileLoad | undefined;
  readonly enabled: boolean;
  /** The controlled device is not connected: the settings editor cannot open, and the card says so (ST-01, MX-74). */
  readonly editDisabled: boolean;
  readonly onSelect: (profileId: string) => void;
  readonly onEdit: () => void;
}

/** The caption of a chip. */
function chipLabel(t: Translator["t"], id: SummaryChipId): string {
  switch (id) {
    case "start":
      return t("controlPanel.device.profileCard.start");
    case "mode":
      return t("controlPanel.device.profileCard.mode");
    case "energy":
      return t("controlPanel.device.profileCard.energy");
    case "metronome":
      return t("controlPanel.device.profileCard.metronome");
    case "transmission":
      return t("controlPanel.device.profileCard.transmission");
    default: {
      const unexpected: never = id;
      return unexpected;
    }
  }
}

/** The words the summary mapping needs, from the catalogue and the labels of the device. */
function useSummaryText(props: ProfileCardProps): () => SummaryText {
  const translator = useTranslator();
  const { t } = translator;
  return () => {
    const labels = props.definition?.setupLabels;
    return {
      option: (path, value): string => {
        const key = labels?.option(path, value);
        return key === undefined ? String(value) : titleText(translator, key);
      },
      mode: (mode) => modeLabelOf(t, mode),
      joules: (energies) =>
        t("controlPanel.device.profileCard.energyJoules", { list: energies.join(" / ") }),
      metronomeOn: (ratio) => t("controlPanel.device.profileCard.metronomeOn", { ratio }),
      metronomeOff: t("controlPanel.device.profileCard.metronomeOff"),
      both: (manual, aed) => t("controlPanel.device.profileCard.energyBoth", { manual, aed }),
    };
  };
}

/** The values of the loaded profile; none while it loads or when it could not be loaded. */
function summaryValues(props: ProfileCardProps, text: SummaryText): SummaryValues | undefined {
  const { model, definition, values } = props;
  if (model === undefined || definition === undefined || values === undefined) {
    return undefined;
  }
  return values.kind === "failed"
    ? undefined
    : profileSummary(model, values.profile, definition, text);
}

/** Props of the row of chips. */
interface ChipsProps {
  readonly summary: SummaryValues | undefined;
  readonly capabilities: MonitorCapabilities;
}

/** The value of a chip in the summary, if the profile has one. */
function chipValue(summary: SummaryValues, id: SummaryChipId): string | undefined {
  switch (id) {
    case "start":
      return summary.start;
    case "mode":
      return summary.mode;
    case "energy":
      return summary.energy;
    case "metronome":
      return summary.metronome;
    case "transmission":
      return summary.transmission;
    default: {
      const unexpected: never = id;
      return unexpected;
    }
  }
}

/** The row of chips: caption over a bold value, wrapping; a dash for a value the profile does not have (PV-09). */
const Chips: Component<ChipsProps> = (props) => {
  const { t } = useTranslator();
  return (
    <ul class={styles["chips"]} aria-label={t("controlPanel.device.profileCard.chips")}>
      <For each={visibleChipIds(props.capabilities)}>
        {(id) => (
          <li class={styles["chip"]}>
            <span class={styles["chipLabel"]}>{chipLabel(t, id)}</span>
            <span class={styles["chipValue"]}>
              {props.summary === undefined
                ? t("controlPanel.patient.dash")
                : (chipValue(props.summary, id) ?? t("controlPanel.patient.dash"))}
            </span>
          </li>
        )}
      </For>
    </ul>
  );
};

/** The profile select and "Edit…" (PV-09); "Edit…" is off while the panel is not joined (MX-78). */
const HeadActions: Component<ProfileCardProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["profileActions"]}>
      <div class={styles["profileSelect"]}>
        <Select
          id="device-setup-profile"
          block
          labelHidden
          label={t("controlPanel.device.profileRow")}
          value={props.profileId}
          options={profileSelectOptions(t, props.profiles, props.profileId)}
          disabled={!props.enabled}
          onChange={props.onSelect}
        />
      </div>
      <Button
        label={t("controlPanel.device.profileCard.edit")}
        variant="secondary"
        disabled={props.editDisabled || !props.enabled}
        describedBy={props.editDisabled ? "device-settings-reason" : undefined}
        onClick={props.onEdit}
      />
    </div>
  );
};

/**
 * The profile card, last in the view (PV-09): "Setup profile · <name>", the profile select and
 * "Edit…", the paragraph that says what a profile is, the hint of the model (FD-04) and the summary
 * chips of the profile that is in force.
 */
export const ProfileCard: Component<ProfileCardProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  const [explaining, setExplaining] = createSignal(false);
  const text = useSummaryText(props);
  return (
    <Card variant="flat" title={t("controlPanel.device.profileRow")} titleHidden>
      <div class={styles["cardHead"]}>
        <DeviceCardTitle title={t("controlPanel.device.profileRow")} name={props.deviceName} />
      </div>
      <HeadActions {...props} />
      <p class={styles["profileLead"]}>{t("controlPanel.device.profileCard.lead")}</p>
      <Show when={props.definition?.profileHintKey}>
        {(key) => <p class={styles["hint"]}>{titleText(translator, key())}</p>}
      </Show>
      <Chips summary={summaryValues(props, text())} capabilities={props.capabilities} />
      <div class={styles["quietLinkRow"]}>
        <Button
          label={t("controlPanel.device.profileCard.explain")}
          variant="quiet"
          onClick={() => {
            setExplaining(true);
          }}
        />
      </div>
      <Show when={props.editDisabled}>
        <p id="device-settings-reason" class={styles["settingsReason"]}>
          {t("controlPanel.settings.unavailable")}
        </p>
      </Show>
      <ProfileExplainerDialog
        open={explaining()}
        onClose={() => {
          setExplaining(false);
        }}
      />
    </Card>
  );
};
