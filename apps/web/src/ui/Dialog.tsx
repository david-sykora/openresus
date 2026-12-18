import { Show, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { classNames } from "./class-names.js";
import { focusFirstAction, rememberFocus, restoreFocusAfterClose } from "./dialog-sync.js";
import { LinkButton } from "./LinkButton.js";
import { registerModal } from "./modal-stack.js";
import styles from "./overlay.module.css";
import { CloseIcon } from "./paper-icons.js";

import type { ElementHolder, FocusMemory } from "./dialog-sync.js";
import type { Component, JSX } from "solid-js";

/**
 * How a {@link Dialog} is placed: `standard` is the centred card of 24 rem; `adaptive` (LK-09) is a
 * bottom sheet below 700 px of the overlay and a centred dialog of at most 30 rem from 700 px, with a
 * close action of text and an × icon in the head. It is never the right-side sheet. `panel` (MX-06)
 * opens from the right from 700 px of the overlay, full height, 38.75 rem wide and never wider than
 * the window, and covers the window below 700 px; its head has the title and the × button.
 */
export type DialogPresentation = "standard" | "adaptive" | "panel";

/** Props shared by {@link Dialog} and {@link Sheet}. */
export interface DialogProps {
  /** Whether the dialog is open. */
  readonly open: boolean;
  /** Accessible name, also the visible heading. */
  readonly title: string;
  /** Id of the heading, referenced by `aria-labelledby`. */
  readonly titleId: string;
  /** Accessible name of the × close button. */
  readonly closeLabel: string;
  /** Called when the user closes the dialog, including with Escape. */
  readonly onClose: () => void;
  /** The dialog body. */
  readonly children: JSX.Element;
  /** Extra surface class for a dialog that needs a size of its own (the ECG leads, more drugs). */
  readonly sizeClass?: string | undefined;
}

/** Props of an in-flow sample of the dialog chrome (the gallery, not a modal). */
export interface DialogPreviewProps {
  /** Visible heading. */
  readonly title: string;
  /** The sample body. */
  readonly children: JSX.Element;
}

/** Props of {@link Dialog}: the shared props and the presentation. */
export interface DialogWithPresentationProps extends DialogProps {
  /** How the dialog is placed. The default is `standard`, the look of every existing dialog. */
  readonly presentation?: DialogPresentation;
}

/** Props of the shared frame. */
interface ModalProps extends DialogWithPresentationProps {
  /** Which surface to draw. */
  readonly kind: "dialog" | "sheet";
}

/** Tracks whether the active pointer went down on the scrim itself. */
interface ScrimGesture {
  onScrim: boolean;
}

/** The pieces of a layer that the behaviour needs. */
interface LayerParts {
  readonly layer: ElementHolder<HTMLDivElement>;
  readonly surface: ElementHolder<HTMLDialogElement>;
}

/**
 * Registers the open surface with the stack of modals, moves focus into it and gives it back to
 * the opener on close. The page parts under the scrim are live again before focus goes back.
 */
function useSurfaceLifecycle(props: ModalProps, parts: LayerParts): void {
  const memory: FocusMemory = { current: undefined };
  let unregister: (() => void) | undefined;
  rememberFocus(memory);
  onMount(() => {
    const { layer, surface } = parts;
    if (layer.current === undefined || surface.current === undefined) {
      return;
    }
    unregister = registerModal({
      layer: layer.current,
      surface: surface.current,
      close: () => {
        props.onClose();
      },
    });
    focusFirstAction(surface.current);
  });
  onCleanup(() => {
    unregister?.();
    restoreFocusAfterClose(parts.surface.current, memory);
  });
}

/** Props of {@link DialogHead}. */
interface DialogHeadProps {
  readonly title: string;
  readonly titleId: string;
  readonly closeLabel: string;
  readonly adaptive: boolean;
  readonly onClose: () => void;
}

/** The title and the close action: a square × button, or in the adaptive look a text action with an × icon. */
const DialogHead: Component<DialogHeadProps> = (props) => {
  return (
    <div class={styles["titleRow"]}>
      <h2 id={props.titleId} class={styles["title"]}>
        {props.title}
      </h2>
      <Show
        when={props.adaptive}
        fallback={
          <button
            type="button"
            class={styles["closeIcon"]}
            aria-label={props.closeLabel}
            onClick={() => {
              props.onClose();
            }}
          >
            {"×"}
          </button>
        }
      >
        <LinkButton
          compact
          label={props.closeLabel}
          leadingIcon={<CloseIcon size={18} />}
          onClick={() => {
            props.onClose();
          }}
        />
      </Show>
    </div>
  );
};

/** The class of the scrim layer: the sheet and the adaptive dialog sit at the bottom edge on a phone. */
function layerClass(
  kind: ModalProps["kind"],
  presentation: DialogPresentation,
): string | undefined {
  if (kind === "sheet") {
    return styles["layerSheet"];
  }
  return presentation === "adaptive" ? styles["layerAdaptive"] : undefined;
}

/**
 * The class of the surface. The panel has none: the attribute of its layer selects its rules, so
 * the class map of this module, which the landing entry carries, does not grow for it (LB-06).
 */
function surfaceClass(
  kind: ModalProps["kind"],
  presentation: DialogPresentation,
): string | undefined {
  if (kind === "sheet") {
    return styles["sheet"];
  }
  if (presentation === "panel") {
    return undefined;
  }
  return presentation === "adaptive" ? styles["adaptive"] : styles["dialog"];
}

const ModalLayer: Component<ModalProps> = (props) => {
  const parts: LayerParts = { layer: { current: undefined }, surface: { current: undefined } };
  const gesture: ScrimGesture = { onScrim: false };
  const presentation = (): DialogPresentation =>
    props.kind === "dialog" ? (props.presentation ?? "standard") : "standard";
  useSurfaceLifecycle(props, parts);
  return (
    <div
      ref={(element) => {
        parts.layer.current = element;
      }}
      class={classNames([styles["layer"], layerClass(props.kind, presentation())])}
      data-presentation={presentation() === "panel" ? "panel" : undefined}
      onPointerDown={(event) => {
        gesture.onScrim = event.target === parts.layer.current;
      }}
      onClick={(event) => {
        const closing = gesture.onScrim && event.target === parts.layer.current;
        gesture.onScrim = false;
        if (closing) {
          props.onClose();
        }
      }}
    >
      <dialog
        ref={(element) => {
          parts.surface.current = element;
        }}
        open
        class={classNames([surfaceClass(props.kind, presentation()), props.sizeClass])}
        aria-labelledby={props.titleId}
        aria-modal="true"
      >
        <DialogHead
          title={props.title}
          titleId={props.titleId}
          closeLabel={props.closeLabel}
          adaptive={presentation() === "adaptive"}
          onClose={props.onClose}
        />
        <div class={styles["body"]}>{props.children}</div>
      </dialog>
    </div>
  );
};

/** The open surface in a scrim layer of its own, outside the page so the page can be inert. */
const Modal: Component<ModalProps> = (props) => {
  return (
    <Show when={props.open}>
      <Portal>
        <ModalLayer {...props} />
      </Portal>
    </Show>
  );
};

/**
 * A dialog centred in the window over a scrim that covers the whole window, the dock included
 * (CR-05). Escape, × and a click on the scrim (pointer down and click both on the scrim, so a drag
 * that ends there does not count) ask the owner to close; closing returns focus to the opener. With
 * `presentation="adaptive"` it is a bottom sheet below 700 px of the overlay and a centred dialog
 * of at most 30 rem from 700 px, closed by a text action with an × icon (LK-09). With
 * `presentation="panel"` it is the panel of the run screen: from the right from 700 px, full
 * height, 38.75 rem wide, covering the window below 700 px (MX-06); the modal rules are the same.
 */
export const Dialog: Component<DialogWithPresentationProps> = (props) => {
  return <Modal {...props} kind="dialog" />;
};

/**
 * A sheet: the same scrim and focus cycle as a dialog, placed by width (CR-05). It comes up from
 * the bottom below 700 px with rounded top corners and at most 88 % of the height, is centred from
 * 700 px, and opens from the right at 36 rem, full height, from `--split`. Escape, × and a click
 * outside close it and return focus.
 */
export const Sheet: Component<DialogProps> = (props) => {
  return <Modal {...props} kind="sheet" />;
};

/** The dialog surface in the page flow, so a screenshot can show it without a modal. */
export const DialogPreview: Component<DialogPreviewProps> = (props) => {
  return (
    <div class={styles["panel"]}>
      <div class={styles["titleRow"]}>
        <h2 class={styles["title"]}>{props.title}</h2>
        <span class={styles["closeIcon"]} aria-hidden="true">
          {"×"}
        </span>
      </div>
      <div class={styles["body"]}>{props.children}</div>
    </div>
  );
};
