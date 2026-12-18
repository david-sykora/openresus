import { Gallery } from "../ui/gallery/Gallery.js";
import styles from "./DevUiPage.module.css";

import type { Component } from "solid-js";

/** Developer gallery of the base components. Not linked from the landing page. */
export const DevUiPage: Component = () => {
  return (
    <div class={styles["page"]}>
      <Gallery />
    </div>
  );
};
