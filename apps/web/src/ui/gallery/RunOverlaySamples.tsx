import { createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { Button } from "../Button.js";
import { Dialog } from "../Dialog.js";
import { Toast, ToastHost } from "../Toast.js";
import styles from "./Gallery.module.css";

import type { ToastRequest, ToastTone } from "../Toast.js";
import type { Component } from "solid-js";

/**
 * The toasts in both tones, in the flow, and two buttons that show one in a host (MX-05). The host
 * runs on the clock of the services, so it closes itself after five seconds.
 */
export const RunToastSamples: Component = () => {
  const { t } = useTranslator();
  const { clock } = useServices();
  const [request, setRequest] = createSignal<ToastRequest | undefined>(undefined);
  let next = 1;
  const show = (tone: ToastTone): void => {
    const text =
      tone === "danger"
        ? t("controlPanel.ui.gallery.run.toastDanger")
        : t("controlPanel.ui.gallery.run.toastNeutral");
    setRequest({ id: next, text, tone });
    next += 1;
  };
  const ignore = (): void => {
    // The in-flow samples are pictures of the box; nothing closes them.
  };
  return (
    <div class={styles["paperBlock"]}>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.run.runToasts")}</h3>
      <div class={styles["toastColumn"]}>
        <Toast
          text={t("controlPanel.ui.gallery.run.toastNeutral")}
          tone="neutral"
          closeLabel={t("controlPanel.ui.gallery.run.toastClose")}
          onClose={ignore}
        />
        <Toast
          text={t("controlPanel.ui.gallery.run.toastDanger")}
          tone="danger"
          closeLabel={t("controlPanel.ui.gallery.run.toastClose")}
          onClose={ignore}
        />
      </div>
      <div class={styles["chipRow"]}>
        <Button
          variant="secondary"
          label={t("controlPanel.ui.gallery.run.toastShow")}
          onClick={() => {
            show("neutral");
          }}
        />
        <Button
          variant="secondary"
          label={t("controlPanel.ui.gallery.run.toastShowDanger")}
          onClick={() => {
            show("danger");
          }}
        />
      </div>
      <div class={styles["toastStage"]} data-testid="toast-stage">
        <ToastHost
          toast={request()}
          clock={clock}
          closeLabel={t("controlPanel.ui.gallery.run.toastClose")}
        />
      </div>
    </div>
  );
};

/** The panel, opened by a button (MX-06). */
export const RunPanelSample: Component = () => {
  const { t } = useTranslator();
  const [open, setOpen] = createSignal(false);
  return (
    <div class={styles["paperBlock"]}>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.run.runPanel")}</h3>
      <Button
        variant="secondary"
        label={t("controlPanel.ui.gallery.run.panelOpen")}
        onClick={() => {
          setOpen(true);
        }}
      />
      <Dialog
        open={open()}
        presentation="panel"
        title={t("controlPanel.ui.gallery.run.panelTitle")}
        titleId="gallery-run-panel-title"
        closeLabel={t("controlPanel.ui.gallery.run.panelClose")}
        onClose={() => {
          setOpen(false);
        }}
      >
        <p>{t("controlPanel.ui.gallery.run.panelBody")}</p>
      </Dialog>
    </div>
  );
};
