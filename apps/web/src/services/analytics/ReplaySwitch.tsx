import { Show, createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Switch } from "../../ui/Switch.js";
import { useAnalytics } from "./analytics-context.js";
import styles from "./replay-switch.module.css";

import type { Component } from "solid-js";

/**
 * The switch of the About dialog that turns the recording of the screen off and on (AR-03):
 * "Screen recording", on by default, with a short line after switching off, because a recorder that
 * runs cannot be unloaded. It does not touch the measurement of visits. Without a recorder there is
 * nothing to switch and nothing is shown.
 */
export const ReplaySwitch: Component = () => {
  const { t } = useTranslator();
  const replay = useAnalytics().runtime()?.replay;
  // Set when the visitor switches off a recording that was on: it ends with the page, not at once.
  const [switchedOff, setSwitchedOff] = createSignal(false);
  return (
    <Show when={replay}>
      {(current) => (
        <div class={styles["replay"]}>
          <Switch
            label={t("landing.about.replay.label")}
            checked={current().recording()}
            onChange={(checked) => {
              setSwitchedOff(!checked && current().recording());
              if (checked) {
                current().switchOn();
              } else {
                current().switchOff();
              }
            }}
          />
          <Show when={switchedOff()}>
            <p class={styles["reload"]} role="status">
              {t("landing.about.replay.reload")}
            </p>
          </Show>
        </div>
      )}
    </Show>
  );
};
