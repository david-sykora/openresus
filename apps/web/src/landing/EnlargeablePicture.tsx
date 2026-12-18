import { createSignal, createUniqueId } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import { Dialog } from "../ui/Dialog.js";
import styles from "./EnlargeablePicture.module.css";
import dialogStyles from "./PictureDialog.module.css";

import type { PictureSource } from "./pictures.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link EnlargeablePicture}. */
export interface EnlargeablePictureProps {
  /** The picture; its large file is loaded only when the dialog opens (LN-24). */
  readonly source: PictureSource;
  /** Text alternative, also the name of the dialog. */
  readonly alt: string;
  /** The picture in the page. */
  readonly children: JSX.Element;
}

/**
 * The magnifier badge in the corner of a picture (LL-24): decoration only, the button has its
 * own name.
 */
const MagnifierBadge: Component = () => {
  return (
    <span class={styles["badge"]} aria-hidden="true" data-badge="magnifier">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <circle cx="11" cy="11" r="6" />
        <path d="M20 20l-4.5-4.5" />
        <path d="M11 8v6" />
        <path d="M8 11h6" />
      </svg>
    </span>
  );
};

/**
 * Makes the picture in the page one button, "Enlarge picture", that opens the large file in the
 * shared `Dialog` with the alt text as its name (LN-24). The large file is not in the page until
 * the dialog is open: the dialog renders nothing while it is closed. Esc, the close button and a
 * click outside close it and give the focus back to the button. The children of a button are
 * presentational, so the alt text is the description of the button (`aria-describedby`) and a screen
 * reader still gets it. A 44 px magnifier badge sits in the lower right corner of the button.
 */
export const EnlargeablePicture: Component<EnlargeablePictureProps> = (props) => {
  const { t } = useTranslator();
  const [open, setOpen] = createSignal(false);
  const titleId = createUniqueId();
  const descriptionId = createUniqueId();
  return (
    <>
      <button
        type="button"
        class={styles["open"]}
        aria-label={t("landing.steps.pictures.enlarge")}
        aria-describedby={descriptionId}
        onClick={() => {
          setOpen(true);
        }}
      >
        {props.children}
        <MagnifierBadge />
      </button>
      <span id={descriptionId} hidden>
        {props.alt}
      </span>
      <Dialog
        open={open()}
        title={props.alt}
        titleId={titleId}
        closeLabel={t("landing.steps.pictures.close")}
        sizeClass={dialogStyles["surface"]}
        onClose={() => {
          setOpen(false);
        }}
      >
        <img class={dialogStyles["image"]} src={props.source.large} alt="" />
      </Dialog>
    </>
  );
};
