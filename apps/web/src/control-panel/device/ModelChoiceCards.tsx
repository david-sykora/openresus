import { For } from "solid-js";

import { hasTherapy } from "@openresus/protocol";
import type { DeviceId } from "@openresus/protocol";

import { titleText } from "../../device-host/title-text.js";
import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { classNames } from "../../ui/class-names.js";
import { moveRadioFocus } from "../../ui/roving-index.js";
import { modelCapabilities } from "../shell/session-capabilities.js";
import styles from "./device.module.css";

import type { Component } from "solid-js";

/** Props of {@link ModelChoiceCards}. */
export interface ModelChoiceCardsProps {
  /** The model that is chosen. */
  readonly chosen: DeviceId | undefined;
  /** The accessible name of the group. */
  readonly label: string;
  /** The cards cannot be chosen: the panel is not joined, and a choice makes a pending slot (MX-78). */
  readonly disabled?: boolean | undefined;
  readonly onChoose: (model: DeviceId) => void;
}

/** One monitor model as a card. */
interface MonitorChoice {
  readonly id: DeviceId;
  readonly name: string;
}

/**
 * The monitor models as a radio group of cards (PV-06): one card per monitor of the registry, the
 * chosen one in the selection colours. The arrow keys move the focus, Space and Enter choose. Each
 * card names the kind: a monitor / defibrillator, or a patient monitor for a model without therapy
 * (NT-08). Choosing sends nothing: the model of the new link is the sheet's own.
 */
export const ModelChoiceCards: Component<ModelChoiceCardsProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  const services = useServices();
  const monitors = (): readonly MonitorChoice[] =>
    services.devices
      .filter((definition) => definition.manifest.kind === "monitor")
      .map((definition) => ({
        id: definition.manifest.id,
        name: titleText(translator, definition.manifest.titleKey),
      }));
  const tabStop = (model: DeviceId): boolean => model === (props.chosen ?? monitors()[0]?.id);
  return (
    <div
      class={styles["modelChoice"]}
      role="radiogroup"
      aria-label={props.label}
      onKeyDown={moveRadioFocus}
    >
      <For each={monitors()}>
        {(monitor) => (
          <button
            type="button"
            role="radio"
            class={classNames([
              styles["choiceCard"],
              monitor.id === props.chosen ? styles["choiceChosen"] : undefined,
            ])}
            aria-checked={monitor.id === props.chosen}
            disabled={props.disabled === true}
            tabIndex={tabStop(monitor.id) ? 0 : -1}
            onClick={() => {
              props.onChoose(monitor.id);
            }}
          >
            <span class={styles["choiceName"]}>{monitor.name}</span>
            <span class={styles["choiceKind"]}>
              {hasTherapy(modelCapabilities(monitor.id))
                ? t("controlPanel.preparation.modelKind")
                : t("controlPanel.preparation.modelKindPatientMonitor")}
            </span>
          </button>
        )}
      </For>
    </div>
  );
};
