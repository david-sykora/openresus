import { For, Show } from "solid-js";

import { classNames } from "./class-names.js";
import { qrMatrix } from "./qr-matrix.js";
import styles from "./QrCode.module.css";

import type { QrMatrix } from "./qr-matrix.js";
import type { Component } from "solid-js";

/** How big the symbol is: `default` is 128 px, `medium` 160 px and `large` 200 px (SX-57, SX-59). */
export type QrCodeSize = "default" | "medium" | "large";

/** Props of {@link QrCode}. */
export interface QrCodeProps {
  /** The text encoded in the symbol. It is also shown beside the symbol. */
  readonly text: string;
  /** Accessible name of the symbol. */
  readonly label: string;
  /**
   * Writes the encoded text beside the symbol (the default). Turn it off only
   * when the caller shows the same text next to the symbol itself.
   */
  readonly showText?: boolean;
  /** The size of the symbol; `default` when absent. */
  readonly size?: QrCodeSize;
}

function sizeClass(size: QrCodeSize | undefined): string | undefined {
  switch (size) {
    case "medium":
      return styles["medium"];
    case "large":
      return styles["large"];
    case "default":
    case undefined:
      return undefined;
    default: {
      const unexpected: never = size;
      return unexpected;
    }
  }
}

/**
 * An SVG QR symbol. The encoded text is written next to it, so the code is not
 * the only way to read the value.
 */
export const QrCode: Component<QrCodeProps> = (props) => {
  const matrix = (): QrMatrix => qrMatrix(props.text);
  const size = (): string => matrix().size.toString();
  return (
    <div class={styles["wrap"]} data-analytics-block="">
      <svg
        class={classNames([styles["symbol"], sizeClass(props.size)])}
        viewBox={`0 0 ${size()} ${size()}`}
        role="img"
        aria-label={props.label}
      >
        <For each={matrix().cells}>
          {(cell) => <rect class={styles["ink"]} x={cell.x} y={cell.y} width="1" height="1" />}
        </For>
      </svg>
      <Show when={props.showText !== false}>
        <p class={styles["text"]}>{props.text}</p>
      </Show>
    </div>
  );
};
