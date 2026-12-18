import { Show, createEffect, createSignal, createUniqueId, onCleanup } from "solid-js";

import { Button } from "./Button.js";
import styles from "./InfoTip.module.css";

import type { ElementHolder } from "./dialog-sync.js";
import type { Accessor, Component } from "solid-js";

/** The quiet action inside the panel of an {@link InfoTip}, for example "More…" (PO-05). */
export interface InfoTipAction {
  /** Visible label. It is also the accessible name. */
  readonly label: string;
  /** Called after the panel is closed and the focus is back on the info button. */
  readonly onSelect: () => void;
}

/** Props of {@link InfoTip}. */
export interface InfoTipProps {
  /** Accessible name of the info button, for example "What does a profile set?". */
  readonly label: string;
  /** The text of the panel. */
  readonly text: string;
  /** A quiet link at the end of the panel; it closes the panel before it acts. */
  readonly action?: InfoTipAction;
}

/** The room the panel keeps to the window edge, in px. */
const EDGE_MARGIN_PX = 8;

/** The one tip that is open; at most one is open at a time per screen (PO-05). */
const [openTip, setOpenTip] = createSignal<string | undefined>(undefined);

/**
 * How far to shift a panel that starts at the left edge of its button so that it stays inside the
 * window: a panel that would run over the right edge moves left, one that would run over the left
 * edge moves right (PO-05).
 *
 * @param anchorLeft - Left edge of the button in the window.
 * @param panelWidth - Width of the panel.
 * @param windowWidth - Width of the window.
 * @returns The offset in px, negative to the left.
 */
export function panelOffset(anchorLeft: number, panelWidth: number, windowWidth: number): number {
  const rightOverflow = anchorLeft + panelWidth + EDGE_MARGIN_PX - windowWidth;
  const shifted = rightOverflow > 0 ? -rightOverflow : 0;
  const leftOverflow = EDGE_MARGIN_PX - (anchorLeft + shifted);
  return leftOverflow > 0 ? shifted + leftOverflow : shifted;
}

/** Which side of the button the panel opens on (PO-05). */
export type PanelSide = "below" | "above";

/**
 * Whether the panel opens under its button or, when the room below is smaller than the panel and the
 * room above is larger than the room below, over it, so that it never runs out of the window.
 *
 * @param anchorTop - Top edge of the button in the window.
 * @param anchorBottom - Bottom edge of the button in the window.
 * @param panelHeight - Height of the panel.
 * @param windowHeight - Height of the window.
 */
export function panelSide(
  anchorTop: number,
  anchorBottom: number,
  panelHeight: number,
  windowHeight: number,
): PanelSide {
  const roomBelow = windowHeight - anchorBottom - EDGE_MARGIN_PX;
  const roomAbove = anchorTop - EDGE_MARGIN_PX;
  return roomBelow < panelHeight && roomAbove > roomBelow ? "above" : "below";
}

/** Puts the panel under its button, or over it when there is no room below, and inside the window. */
function placePanel(button: HTMLElement | undefined, panel: HTMLElement): void {
  if (button === undefined) {
    return;
  }
  panel.style.setProperty("inset-inline-start", "0px");
  const anchor = button.getBoundingClientRect();
  const size = panel.getBoundingClientRect();
  const offset = panelOffset(anchor.left, size.width, document.documentElement.clientWidth);
  panel.style.setProperty("inset-inline-start", `${offset.toString()}px`);
  panel.dataset["side"] = panelSide(
    anchor.top,
    anchor.bottom,
    size.height,
    document.documentElement.clientHeight,
  );
}

/** The 18 px stroke icon of the button: a circle with a dot over a short stem. */
const InfoIcon: Component = () => {
  return (
    <svg class={styles["icon"]} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2" />
      <path d="M12 11v6M12 7.5v.5" fill="none" stroke="currentColor" stroke-width="2" />
    </svg>
  );
};

/** Props of {@link InfoButton}. */
interface InfoButtonProps {
  readonly label: string;
  readonly open: boolean;
  /** Id of the panel the button controls. */
  readonly controls: string;
  /** Receives the button element, so the tip can focus and measure it. */
  readonly holder: ElementHolder<HTMLButtonElement>;
  readonly onToggle: () => void;
}

/** The round button: tap, click, Enter or Space toggles the panel (PO-05). */
const InfoButton: Component<InfoButtonProps> = (props) => {
  return (
    <button
      ref={(element) => {
        props.holder.current = element;
      }}
      type="button"
      class={styles["button"]}
      aria-label={props.label}
      aria-expanded={props.open}
      aria-controls={props.controls}
      onClick={() => {
        props.onToggle();
      }}
    >
      <span class={styles["circle"]}>
        <InfoIcon />
      </span>
    </button>
  );
};

/** Props of {@link InfoPanel}. */
interface InfoPanelProps {
  readonly id: string;
  readonly text: string;
  readonly action: InfoTipAction | undefined;
  /** Receives the panel element, so the tip can place it. */
  readonly holder: ElementHolder<HTMLDivElement>;
  /** The quiet link was pressed. */
  readonly onAction: (action: InfoTipAction) => void;
}

/** The panel: the text and, when there is one, the quiet link (PO-05). */
const InfoPanel: Component<InfoPanelProps> = (props) => {
  return (
    <div
      ref={(element) => {
        props.holder.current = element;
      }}
      id={props.id}
      role="note"
      class={styles["panel"]}
    >
      <p class={styles["text"]}>{props.text}</p>
      <Show when={props.action}>
        {(action) => (
          <Button
            variant="quiet"
            label={action().label}
            onClick={() => {
              props.onAction(action());
            }}
          />
        )}
      </Show>
    </div>
  );
};

/** What {@link watchDismissal} needs from the tip. */
interface Dismissal {
  /** Whether this tip is the open one. */
  readonly open: Accessor<boolean>;
  /** Whether a node belongs to the tip (its button or its panel). */
  readonly inside: (node: Node) => boolean;
  /** Closes the tip; `focusButton` puts the focus on its button. */
  readonly close: (focusButton: boolean) => void;
}

/**
 * While the tip is open, Escape closes it and gives the focus to the button, and a click outside
 * closes it; the focus goes back only when that click took it nowhere (PO-05).
 */
function watchDismissal(tip: Dismissal): void {
  createEffect(() => {
    if (!tip.open()) {
      return;
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.stopPropagation();
        tip.close(true);
      }
    };
    const onClick = (event: MouseEvent): void => {
      const target = event.target;
      if (!(target instanceof Node && tip.inside(target))) {
        tip.close(document.activeElement === null || document.activeElement === document.body);
      }
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("click", onClick, true);
    onCleanup(() => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("click", onClick, true);
    });
  });
}

/**
 * An info toggletip: a 28 px round quiet button with an info icon and a 44 px hit area. A tap, a
 * click, Enter or Space opens a small non-modal panel under it; Escape, a second tap or a click
 * outside closes it and the focus is on the button again. Nothing opens on hover (PO-05). The panel
 * is a `note`, not a `tooltip`, because it may hold a link.
 */
export const InfoTip: Component<InfoTipProps> = (props) => {
  const id = createUniqueId();
  const panelId = `${id}-panel`;
  const buttonHolder: ElementHolder<HTMLButtonElement> = { current: undefined };
  const panelHolder: ElementHolder<HTMLDivElement> = { current: undefined };
  const open = (): boolean => openTip() === id;
  const close = (focusButton: boolean): void => {
    if (open()) {
      setOpenTip(undefined);
    }
    if (focusButton) {
      buttonHolder.current?.focus();
    }
  };
  createEffect(() => {
    if (open() && panelHolder.current !== undefined) {
      placePanel(buttonHolder.current, panelHolder.current);
    }
  });
  watchDismissal({
    open,
    inside: (node) => buttonHolder.current?.parentElement?.contains(node) ?? false,
    close,
  });
  onCleanup(() => {
    close(false);
  });
  return (
    <span class={styles["tip"]}>
      <InfoButton
        label={props.label}
        open={open()}
        controls={panelId}
        holder={buttonHolder}
        onToggle={() => {
          if (open()) {
            close(true);
          } else {
            setOpenTip(id);
          }
        }}
      />
      <Show when={open()}>
        <InfoPanel
          id={panelId}
          text={props.text}
          action={props.action}
          holder={panelHolder}
          onAction={(action) => {
            close(true);
            action.onSelect();
          }}
        />
      </Show>
    </span>
  );
};
