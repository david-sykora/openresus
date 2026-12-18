import { For, createUniqueId } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { Disclosure } from "../../ui/Disclosure.js";
import { modelName } from "./model-name.js";
import { missingDisjunction, missingText } from "./scenario-availability.js";
import styles from "./scenario-list.module.css";
import { LockIcon } from "./setup-icons.js";

import type { LockedScenario, ModelReason } from "./scenario-list-model.js";
import type { Component } from "solid-js";

/** Props of {@link LockedGroup}. */
export interface LockedGroupProps {
  /** The matching scenarios that no connected device can run; the group is not drawn without any. */
  readonly locked: readonly LockedScenario[];
  /** One reason for each connected model, in join order. */
  readonly reasons: readonly ModelReason[];
  readonly open: boolean;
  readonly onToggle: () => void;
}

/**
 * The scenarios that no connected device can run, in one folded card at the end of the list
 * (SX-64): a lock, "Not possible with the connected <models> · <n>" with the models joined by the
 * list format of the language, the reason line of each model under it ("They need …", with several
 * models "<model>: they need …") and the chevron. Open, it lists the scenarios as plain muted rows
 * with a small lock: no button, no link, no reason per row.
 */
export const LockedGroup: Component<LockedGroupProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  const services = useServices();
  const regionId = createUniqueId();
  const nameOf = (reason: ModelReason): string =>
    modelName(translator, reason.deviceId, services.devices);
  const missingOf = (reason: ModelReason): string =>
    reason.same
      ? missingText(t, reason.missing)
      : missingDisjunction(t, translator.locale, reason.missing);
  const heading = (): string =>
    t("controlPanel.preparation.scenario.lockedTitle", {
      models: new Intl.ListFormat(translator.locale, { style: "long", type: "conjunction" }).format(
        props.reasons.map(nameOf),
      ),
      count: props.locked.length,
    });
  const reasonLines = (): string =>
    props.reasons
      .map((reason) =>
        props.reasons.length === 1
          ? t("controlPanel.preparation.scenario.lockedNeeds", { missing: missingOf(reason) })
          : t("controlPanel.preparation.scenario.lockedNeedsModel", {
              model: nameOf(reason),
              missing: missingOf(reason),
            }),
      )
      .join("\n");
  return (
    <Disclosure
      variant="card"
      headingLevel="h3"
      label={heading()}
      description={reasonLines()}
      descriptionLines
      leadingIcon={<LockIcon size={20} />}
      regionId={regionId}
      open={props.open}
      onToggle={props.onToggle}
    >
      <ul class={styles["lockedRows"]}>
        <For each={props.locked}>
          {(lock) => (
            <li class={styles["lockedRow"]}>
              <LockIcon class={styles["lockedIcon"]} size={16} />
              <span>{lock.item.title}</span>
            </li>
          )}
        </For>
      </ul>
    </Disclosure>
  );
};
