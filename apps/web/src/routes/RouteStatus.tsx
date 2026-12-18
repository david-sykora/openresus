import { useTranslator } from "../i18n/translator-context.js";
import { Button } from "../ui/Button.js";
import styles from "./RouteStatus.module.css";

import type { Component } from "solid-js";

/**
 * The quiet full-page state while the code of a route loads (LB-02): the background of the route's
 * theme and a small centred indicator, with an accessible name and no text, so nothing jumps when the
 * page replaces it.
 */
export const RouteBusy: Component = () => {
  const { t } = useTranslator();
  return (
    <div
      class={styles["page"]}
      role="status"
      aria-busy="true"
      aria-label={t("common.route.loading")}
    >
      <span class={styles["indicator"]} aria-hidden="true" />
    </div>
  );
};

/** Props of {@link RouteFailed}. */
export interface RouteFailedProps {
  /** Starts loading the route again. */
  readonly onRetry: () => void;
}

/** The full-page state when the code of a route could not be loaded: a message and "Try again" (LB-02). */
export const RouteFailed: Component<RouteFailedProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["page"]} role="alert">
      <p class={styles["message"]}>{t("common.route.failed")}</p>
      <Button label={t("common.route.retry")} variant="primary" onClick={props.onRetry} />
    </div>
  );
};
