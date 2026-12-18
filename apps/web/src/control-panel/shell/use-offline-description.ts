import { createEffect, onCleanup } from "solid-js";

import type { Accessor } from "solid-js";

/** The controls that cannot be operated: a disabled form control or an element that says so. */
const DISABLED_CONTROLS = ":disabled, [aria-disabled='true']";

/** Marks the controls this module gave a description, so only those lose it again. */
const OWN_MARK = "data-offline-description";

/** Gives every disabled control under `root` that has no description the id of the bar. */
function describeDisabled(root: ParentNode, id: string): void {
  for (const control of root.querySelectorAll(DISABLED_CONTROLS)) {
    if (!control.hasAttribute("aria-describedby")) {
      control.setAttribute("aria-describedby", id);
      control.setAttribute(OWN_MARK, "");
    }
  }
}

/**
 * Takes the description away from the controls this module described, unless a component has set one of
 * its own since: that one stays. The marks are removed either way.
 */
function clearDescriptions(root: ParentNode, id: string): void {
  for (const control of root.querySelectorAll(`[${OWN_MARK}]`)) {
    if (control.getAttribute("aria-describedby") === id) {
      control.removeAttribute("aria-describedby");
    }
    control.removeAttribute(OWN_MARK);
  }
}

/**
 * While `lost` is true, names the bar of the lost connection as the description
 * (`aria-describedby`) of every disabled control in the document, the controls of the content, the
 * dock, the menu and the dialogs alike (MX-85); a control that has a description of its own keeps
 * it. The controls that the screen draws while the connection is down are described too (a
 * `MutationObserver`). When the connection is back the descriptions this function set are taken
 * away.
 *
 * @param lost - Whether the connection is lost and the bar is shown.
 * @param id - The id of the bar.
 * @param root - The part of the document to watch; the whole document by default.
 */
export function useOfflineDescription(
  lost: Accessor<boolean>,
  id: string,
  root: ParentNode = document.body,
): void {
  createEffect(() => {
    if (!lost()) {
      return;
    }
    describeDisabled(root, id);
    const observer = new MutationObserver(() => {
      describeDisabled(root, id);
    });
    // Only added nodes and the attributes that make a control disabled: a description set here is not watched.
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["disabled", "aria-disabled"],
    });
    onCleanup(() => {
      observer.disconnect();
      clearDescriptions(root, id);
    });
  });
}
