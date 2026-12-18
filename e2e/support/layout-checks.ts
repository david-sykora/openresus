import { expect } from "../fixtures/test.js";

import type { Locator, Page } from "@playwright/test";

/** A box in CSS px. */
export interface PageBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** One text of a page with the part of its box the eye sees. */
interface SeenText {
  readonly text: string;
  readonly rect: DOMRect;
}

/** The limits a target is measured against (see {@link smallTargets}). */
interface TargetLimits {
  readonly min: number;
  readonly reach: number;
}

/** The box of an element on the page; the element must be visible. */
export async function boxOf(locator: Locator): Promise<PageBox> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box ?? { x: 0, y: 0, width: 0, height: 0 };
}

/** Whether the document scrolls in either direction. */
export async function documentScrolls(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const element = document.scrollingElement;
    return element === null
      ? true
      : element.scrollHeight !== window.innerHeight || element.scrollWidth !== window.innerWidth;
  });
}

/**
 * The pairs of texts inside `root` whose boxes overlap by more than 1 px in both directions (MX-104:
 * nothing overlaps). Every text node is one box, cut to what the eye sees (an ellipsis, a scroll box or a
 * line clamp clips it); a text that is hidden for the eye (a description only for assistive technology)
 * takes no room and is left out.
 */
export async function textOverlaps(root: Locator): Promise<readonly string[]> {
  return root.evaluate((element) => {
    const seenPart = (rect: DOMRect, holder: Element): DOMRect | undefined => {
      let [left, right, top, bottom] = [rect.left, rect.right, rect.top, rect.bottom];
      for (let box: Element | null = holder; box !== null; box = box.parentElement) {
        const clip = getComputedStyle(box);
        const edge = box.getBoundingClientRect();
        if (clip.overflowX !== "visible") {
          [left, right] = [Math.max(left, edge.left), Math.min(right, edge.right)];
        }
        if (clip.overflowY !== "visible") {
          [top, bottom] = [Math.max(top, edge.top), Math.min(bottom, edge.bottom)];
        }
      }
      return right - left > 0 && bottom - top > 0
        ? new DOMRect(left, top, right - left, bottom - top)
        : undefined;
    };
    const texts: SeenText[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const text = (node.textContent ?? "").trim();
      const holder = node.parentElement;
      if (text === "" || holder === null || getComputedStyle(holder).clipPath !== "none") {
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = seenPart(range.getBoundingClientRect(), holder);
      if (rect !== undefined) {
        texts.push({ text, rect });
      }
    }
    const overlap = (first: DOMRect, second: DOMRect): boolean =>
      Math.min(first.right, second.right) - Math.max(first.left, second.left) > 1 &&
      Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top) > 1;
    return texts.flatMap((first, index) =>
      texts
        .slice(index + 1)
        .filter((second) => overlap(first.rect, second.rect))
        .map((second) => `${first.text} / ${second.text}`),
    );
  });
}

/**
 * The texts inside the elements of `root` that match `selector` and break over more than one line
 * (MX-104: chips, sensor labels and phase cards are cut with an ellipsis, never wrapped). A line
 * that an ancestor clips away counts as a line unless that ancestor cuts by design (an ellipsis or
 * a line clamp).
 */
export async function wrappedTexts(root: Locator, selector: string): Promise<readonly string[]> {
  return root.evaluate((element, within) => {
    // A line that a clipping ancestor hides is cut by design when that ancestor has an ellipsis or a line clamp; without one the text is lost.
    const countsAsLine = (line: DOMRect, from: Element): boolean => {
      for (let box: Element | null = from; box !== null; box = box.parentElement) {
        const clip = getComputedStyle(box);
        const edge = box.getBoundingClientRect();
        const below = clip.overflowY !== "visible" && line.top >= edge.bottom - 1;
        const beyond = clip.overflowX !== "visible" && line.left >= edge.right - 1;
        const cutByDesign =
          clip.textOverflow === "ellipsis" ||
          (clip.getPropertyValue("-webkit-line-clamp") !== "none" &&
            clip.getPropertyValue("-webkit-line-clamp") !== "");
        if ((below || beyond) && cutByDesign) {
          return false;
        }
      }
      return true;
    };
    const found: string[] = [];
    for (const holder of element.querySelectorAll(within)) {
      const walker = document.createTreeWalker(holder, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const text = (node.textContent ?? "").trim();
        const parent = node.parentElement ?? holder;
        const range = document.createRange();
        range.selectNodeContents(node);
        // A text hidden for the eye (a description only for assistive technology) is a box of one pixel and breaks at every word.
        const hidden = getComputedStyle(parent).clipPath !== "none";
        const lines = [...range.getClientRects()].filter((line) => countsAsLine(line, parent));
        // Rects that start at the same height are one line (a line splits at an inline element).
        const heights = new Set(lines.map((line) => Math.round(line.top)));
        if (text !== "" && !hidden && heights.size > 1) {
          found.push(text);
        }
      }
    }
    return found;
  }, selector);
}

/**
 * The visible texts inside `root` that are cut with an ellipsis and whose full text is neither the accessible
 * name of their control (an `aria-label` or a `title` that holds it) nor the content that names it (a button
 * without an `aria-label` is named by its content, which is the full text) (UI-31).
 */
export async function cutWithoutName(root: Locator): Promise<readonly string[]> {
  return root.evaluate((element) => {
    const nameHolds = (candidate: Element, core: string): boolean =>
      (candidate.getAttribute("aria-label") ?? "").includes(core) ||
      (candidate.getAttribute("title") ?? "").includes(core) ||
      (candidate.matches("button, [role='button'], [role='switch'], a") &&
        !candidate.hasAttribute("aria-label"));
    const found: string[] = [];
    for (const holder of element.querySelectorAll("*")) {
      const text = holder.textContent.trim();
      const cut =
        getComputedStyle(holder).textOverflow === "ellipsis" &&
        holder.scrollWidth > holder.clientWidth + 1;
      if (!cut || text === "") {
        continue;
      }
      // A phase card starts its text with a mark or its number ("✓ · ", "5 · "); its name holds the title after it.
      const core = text.replace(/^(?:✓|\d+) · /u, "");
      let named = false;
      for (let box: Element | null = holder; box !== null && !named; box = box.parentElement) {
        named = nameHolds(box, core);
      }
      if (!named) {
        found.push(text);
      }
    }
    return found;
  });
}

/** The smallest side of a control that counts as a target (WCAG 2.2 target size, `--target-min`). */
const TARGET_MIN_PX = 44;

/** How far the target of a sliders icon reaches above and below it, with its row (MX-67). */
const ICON_REACH_PX = 8;

/**
 * The visible controls inside `root` that are smaller than 44 px in either direction, as "name WxH"
 * (MX-104). The sliders icon of a channel is 28 px high and its target is the whole name row, 8 px more above and
 * below: it is measured with that reach. An option of a segmented control fills its group, whose 1 px border is
 * part of the 44 px of the control: it is measured with the group.
 */
export async function smallTargets(root: Locator): Promise<readonly string[]> {
  const limits: TargetLimits = { min: TARGET_MIN_PX, reach: ICON_REACH_PX };
  return root.evaluate((element, limit) => {
    const controls = "button, [role='switch'], [role='radio'], [role='slider'], select, a[href]";
    const sizeOf = (control: Element, name: string): [number, number] => {
      const box = control.getBoundingClientRect();
      if (/^(Advanced|Pokročilé|Додатково): /u.test(name)) {
        const row = control.parentElement?.closest("div");
        return [row?.getBoundingClientRect().width ?? box.width, box.height + 2 * limit.reach];
      }
      const group = control.closest("[role='radiogroup']");
      const groupHeight = group?.getBoundingClientRect().height ?? 0;
      const height = control.matches("[role='radio']")
        ? Math.max(box.height, groupHeight)
        : box.height;
      return [box.width, height];
    };
    const found: string[] = [];
    for (const control of element.querySelectorAll(controls)) {
      const box = control.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0 || getComputedStyle(control).visibility === "hidden") {
        continue;
      }
      const name = control.getAttribute("aria-label") ?? control.textContent.trim();
      const [width, height] = sizeOf(control, name);
      if (Math.min(width, height) < limit.min - 0.5) {
        found.push(`${name} ${String(Math.round(width))}x${String(Math.round(height))}`);
      }
    }
    return found;
  }, limits);
}
