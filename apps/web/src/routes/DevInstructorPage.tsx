import { useLocation, useParams } from "@solidjs/router";
import { Show, createMemo, createSignal } from "solid-js";

import type { InstructorCommand } from "@openresus/protocol";

import { DeviceControls } from "../dev/DeviceControls.js";
import { parseInstructorAddress } from "../dev/instructor-link.js";
import {
  CatalogueControls,
  CprButton,
  DecisionControl,
  MotionButton,
  SensorButtons,
} from "../dev/InstructorControls.js";
import { useInstructorCatalogues, useInstructorClient } from "../dev/use-instructor.js";
import { useTranslator } from "../i18n/translator-context.js";
import { useServices } from "../services/services-context.js";
import styles from "./DevInstructorPage.module.css";

import type { InstructorClient } from "../dev/instructor-client.js";
import type { Component } from "solid-js";

/**
 * Developer page `/dev/instructor/:sessionId#t=<token>`: a few buttons
 * that act as the instructor of a session, to try a device without the control
 * panel. It attaches and detaches each sensor, sets a rhythm, applies a
 * preset, toggles CPR and motion, sets the next analysis decision, and for a device
 * chosen from the devices of the session sets its therapy cable, auxiliary power
 * and battery wells. No page links to it, and the token is read from the
 * URL fragment, so it never reaches a server in a request.
 */
export const DevInstructorPage: Component = () => {
  const { t } = useTranslator();
  const services = useServices();
  const params = useParams();
  const location = useLocation();
  const address = createMemo(() => parseInstructorAddress(params["sessionId"], location.hash));
  const client = useInstructorClient(address, services);
  const { catalogues, failed } = useInstructorCatalogues(address, services);
  const [result, setResult] = createSignal(t("common.dev.instructor.result.none"));

  const send = (command: InstructorCommand): void => {
    void client()
      ?.send(command)
      .then((outcome) => {
        setResult(
          outcome.ok
            ? t("common.dev.instructor.result.sent", { command: command.type })
            : t("common.dev.instructor.result.refused", { error: outcome.error }),
        );
      });
  };

  const stateText = (): string => {
    switch (client()?.state()) {
      case "connected":
        return t("common.dev.instructor.state.connected", {
          sessionId: address()?.sessionId ?? "",
        });
      case "refused":
        return t("common.dev.instructor.state.refused");
      case "unavailable":
        return t("common.dev.instructor.state.unavailable");
      case "connecting":
      case undefined:
        return t("common.dev.instructor.state.connecting");
    }
  };
  const snapshot = (): ReturnType<InstructorClient["snapshot"]> => client()?.snapshot();
  const devices = (): ReturnType<InstructorClient["devices"]> => client()?.devices() ?? [];

  return (
    <main class={styles["page"]}>
      <h1>{t("common.dev.instructor.title")}</h1>
      <Show
        when={address()}
        fallback={<p role="alert">{t("common.dev.instructor.state.invalidAddress")}</p>}
      >
        <output class={styles["output"]}>{stateText()}</output>
        <Show when={failed()}>
          <p role="alert">{t("common.dev.instructor.catalogueFailed")}</p>
        </Show>
        <SensorButtons snapshot={snapshot} send={send} />
        <CatalogueControls catalogues={catalogues} send={send} />
        <CprButton snapshot={snapshot} send={send} />
        <MotionButton snapshot={snapshot} send={send} />
        <DecisionControl send={send} />
        <DeviceControls devices={devices} send={send} />
        <output class={styles["output"]}>{result()}</output>
      </Show>
    </main>
  );
};
