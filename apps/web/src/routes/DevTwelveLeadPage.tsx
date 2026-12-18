import { useSearchParams } from "@solidjs/router";
import { Show, createMemo } from "solid-js";

import { FixedStage, fixedStageSize } from "@openresus/device-sdk/stage";
import { fixturePublication } from "@openresus/device-sdk/twelve-lead";
import type { TwelveLeadFixtureState } from "@openresus/device-sdk/twelve-lead";

import { TwelveLeadMount } from "../device-host/twelve-lead-mount.js";
import { findDeviceDefinition } from "../devices/registry.js";
import styles from "./DevTwelveLeadPage.module.css";

import type { Component } from "solid-js";

/** The model whose name the developer page shows in the list. */
const DEV_DEVICE_ID = "monitor-l15";

/**
 * The state the query parameter `state` asks for: `list` and `sheet`, otherwise `empty`. Only a
 * single value counts.
 */
function stateOf(value: string | string[] | undefined): TwelveLeadFixtureState {
  return value === "list" || value === "sheet" ? value : "empty";
}

/**
 * Developer page `/dev/twelve-lead`: a 1920 x 1080 stage with a plain placeholder for the
 * device art and, outside that stage like in the device host (ADR 0026), the mount of the shared
 * 12-lead view, fed with fixed records. `?state=empty` has no record, `?state=list` has two with
 * the list open, `?state=sheet` shows the second record.
 */
export const DevTwelveLeadPage: Component = () => {
  const [query] = useSearchParams();
  const state = createMemo(() => stateOf(query["state"]));
  return (
    <div class={styles["page"]}>
      <FixedStage stage={fixedStageSize}>
        <div class={styles["art"]} />
      </FixedStage>
      <Show when={findDeviceDefinition(DEV_DEVICE_ID)}>
        {(definition) => (
          <Show when={state()} keyed>
            {(current) => {
              // One publication per state: reading the props again must not build the records again.
              const publication = fixturePublication(current);
              return (
                <TwelveLeadMount
                  publication={publication}
                  titleKey={definition().manifest.titleKey}
                  initialListOpen={current === "list"}
                />
              );
            }}
          </Show>
        )}
      </Show>
    </div>
  );
};
