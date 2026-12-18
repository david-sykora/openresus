import { useParams } from "@solidjs/router";
import { Show, createMemo, createSignal } from "solid-js";

import { formatHotspotEvent } from "../dev/hotspot-event.js";
import { resolveDevLayoutRequest } from "../dev/layout-request.js";
import { LayoutProof } from "../dev/LayoutProof.js";
import { useTranslator } from "../i18n/translator-context.js";
import styles from "./DevLayoutPage.module.css";

import type { HotspotEventRecord } from "../dev/hotspot-event.js";
import type { Component } from "solid-js";

/**
 * Developer page `/dev/layout/:deviceId`: the device image on the fixed stage
 * with every generated hotspot outlined, and the last hotspot event in an
 * overlay outside the stage.
 */
export const DevLayoutPage: Component = () => {
  const translator = useTranslator();
  const params = useParams();
  const [lastEvent, setLastEvent] = createSignal<HotspotEventRecord | undefined>(undefined);

  const request = createMemo(() => resolveDevLayoutRequest(params));
  const lastEventText = (): string => {
    const event = lastEvent();
    return event === undefined
      ? translator.t("common.dev.layout.noEvent")
      : translator.t("common.dev.layout.lastEvent", {
          event: formatHotspotEvent(translator, event),
        });
  };

  return (
    <div class={styles["page"]}>
      <Show
        when={request().entry}
        fallback={
          <p class={styles["message"]}>
            {translator.t("common.dev.layout.unknownDevice", { deviceId: request().deviceId })}
          </p>
        }
      >
        {(device) => (
          <>
            <LayoutProof entry={device()} onEvent={setLastEvent} />
            <aside class={styles["overlay"]}>
              <h1 class={styles["title"]}>
                {translator.t("common.dev.layout.title", { deviceId: device().id })}
              </h1>
              <output class={styles["event"]}>{lastEventText()}</output>
            </aside>
          </>
        )}
      </Show>
    </div>
  );
};
