import type { Page } from "@playwright/test";

/** One text of a page that breaks a rule of the Ukrainian journeys, with the element it is in. */
export interface TextProblem {
  readonly element: string;
  readonly text: string;
  readonly problem: string;
}

/**
 * Abbreviations, units, the product name and the names that stay in English in Ukrainian: a run of
 * three or more Latin letters in a visible text is a problem unless it is one of these.
 */
export const LATIN_ALLOW_LIST: readonly string[] = [
  "OpenResus",
  // The names of the transmission targets of the built-in profiles, values that the panel
  // Monitor shows in its summary.
  "Cardiac",
  "centre",
  "Dispatch",
  // The example address in the warning about a loopback address of the setup.
  "http",
  "port",
  "Monitor",
  "custom",
  "als",
  "aed",
  "factory",
  "passcode",
  "MonitorL15",
  "MonitorC3",
  "monitor-l15",
  "monitor-c3",
  "SpO",
  "EtCO",
  "NIBP",
  "FiO",
  "CO",
  "ECG",
  "ALS",
  "AED",
  "STEMI",
  "NSTE",
  "PCI",
  "ABCDE",
  "XABCDE",
  "ATMIST",
  "SBAR",
  "GCS",
  "AVPU",
  "PEEP",
  "CPAP",
  "NIV",
  "ECLS",
  "ECPR",
  "ERC",
  "QRS",
  "FAST",
  "HOPE",
  "GPL",
  "only",
  "GitHub",
  // The names of the two social networks of the landing bottom bar stay as they are in every
  // language (LL-52).
  "Instagram",
  "Facebook",
  "Open",
  "source",
  "QR",
  "Factory",
  "training",
  "Hz",
  "kPa",
  "mmHg",
  "min",
  "mA",
  "ppm",
  "SYNC",
  "Sync",
  "Auto",
  "PACER",
  "DEMAND",
  "FIX",
  "OVERDRIVE",
  "Pleth",
  "Demand",
  "Wellens",
  "Winter",
  "Cabrera",
  "RL",
  "ID",
  "IP",
  "IO",
  "mmol",
  "mcg",
  "kg",
  "ml",
];

/**
 * The page of a journey in Ukrainian: stores the language of the visitor, finds a text that does
 * not fit its box and a visible text that is not Ukrainian.
 */
export class UkrainianPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** Stores Ukrainian as the language of the visitor before the page loads. */
  public async useUkrainian(): Promise<void> {
    await this.page.addInitScript(() => {
      localStorage.setItem("openresus.locale", "uk");
    });
  }

  /**
   * Waits until every animation and transition of the page that has an end has finished: a chevron
   * halfway through its turn reaches beyond its button, and that is no cut. Endless animations, such
   * as a pulse, are not waited for.
   */
  private async settled(): Promise<void> {
    await this.page.evaluate(async (): Promise<void> => {
      const ending = document.getAnimations().filter((animation) => {
        const end = animation.effect?.getComputedTiming().endTime;
        return typeof end === "number" && Number.isFinite(end);
      });
      await Promise.all(
        ending.map(async (animation): Promise<void> => {
          try {
            await animation.finished;
          } catch {
            // A cancelled animation rejects `finished`; it no longer moves anything, so it is settled.
          }
        }),
      );
    });
  }

  /**
   * The labelled controls, headings and buttons of the page whose text is wider than their box, and
   * whether the document scrolls sideways. The method is the one of the other journeys:
   * `scrollWidth` against `clientWidth`.
   */
  public async cutOff(): Promise<readonly string[]> {
    await this.settled();
    return this.page.evaluate((): string[] => {
      const name = (element: Element): string =>
        `${element.tagName.toLowerCase()} "${element.textContent.trim().slice(0, 60)}"`;
      // The phase row of the panel "Tasks" and the phase strip of the run screen (MX-11) scroll
      // sideways by design: their phase buttons may reach beyond the window and the cards cut line 2
      // with an ellipsis (MX-12); the strip itself must not leave the window (it is found by its role
      // and name).
      const strips = [...document.querySelectorAll("[role='group'], ol")].filter((group) =>
        [
          "Scenario phases",
          "Fáze scénáře",
          "Фази сценарію",
          "Scenario progress",
          "Průběh scénáře",
          "Перебіг сценарію",
        ].includes(group.getAttribute("aria-label") ?? ""),
      );
      const inStrip = (element: Element): boolean =>
        strips.some((strip) => strip.contains(element));
      const reaches = (box: DOMRect): boolean => box.right > window.innerWidth + 1 || box.left < -1;
      const outside = (element: Element, box: DOMRect): boolean =>
        reaches(box) && !inStrip(element);
      const stripProblem = (strip: Element): string | undefined =>
        reaches(strip.getBoundingClientRect()) ? `the phase row leaves the window` : undefined;
      const controlProblem = (element: Element): string | undefined => {
        const box = element.getBoundingClientRect();
        if (box.width <= 2 || box.height <= 2) {
          return undefined;
        }
        if (outside(element, box)) {
          return `${name(element)} leaves the window`;
        }
        return element.scrollWidth > element.clientWidth + 1
          ? `${name(element)} is wider than its box`
          : undefined;
      };
      // The label of a sensor card is cut with an ellipsis by design, on one line, and its full
      // text is the accessible name of the card and its tooltip (MX-115).
      const isSensorLabel = (element: Element): boolean => {
        const card = element.closest("[role='switch']");
        return card !== null && card.getAttribute("title") === element.textContent.trim();
      };
      const ellipsisProblem = (element: Element): string | undefined => {
        const cut =
          element.getBoundingClientRect().width > 2 &&
          !inStrip(element) &&
          !isSensorLabel(element) &&
          getComputedStyle(element).textOverflow === "ellipsis" &&
          element.scrollWidth > element.clientWidth + 1;
        return cut ? `${name(element)} is cut with an ellipsis` : undefined;
      };
      const controls = "button, h1, h2, h3, h4, label, [role='tab'], [role='radio'], a, legend";
      const found = [...document.querySelectorAll(controls)].map(controlProblem);
      found.push(...strips.map(stripProblem));
      // A text cut with an ellipsis in a wide window is cut off too (the rail of the views).
      if (window.innerWidth >= 1000) {
        found.push(...[...document.querySelectorAll("*")].map(ellipsisProblem));
      }
      const root = document.documentElement;
      if (root.scrollWidth > root.clientWidth) {
        found.push(
          `the document scrolls sideways (${String(root.scrollWidth)} > ${String(root.clientWidth)})`,
        );
      }
      return found.filter((problem): problem is string => problem !== undefined);
    });
  }

  /**
   * The visible texts of the page that hold a run of three or more Latin letters that is not in the
   * allow list, or a Czech letter. The language names of the language select are exempt.
   */
  public async notUkrainian(): Promise<readonly TextProblem[]> {
    return this.page.evaluate((allow: readonly string[]): TextProblem[] => {
      const found: TextProblem[] = [];
      const czech = /[ěščřžýůňťďĚŠČŘŽÝŮŇŤĎ]/u;
      const shown = (parent: Element): boolean => {
        const box = parent.getBoundingClientRect();
        const style = getComputedStyle(parent);
        return (
          box.width > 0 &&
          box.height > 0 &&
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          parent.closest("select, script, style, noscript, [aria-hidden='true']") === null
        );
      };
      const allowed = (run: string): boolean =>
        allow.some((word) => run === word || run.startsWith(word) || run.endsWith(word));
      const check = (parent: Element, text: string): void => {
        if (/^[A-Z0-9]{6}$/u.test(text)) {
          return; // the session code
        }
        const name = `${parent.tagName.toLowerCase()}${parent.id === "" ? "" : `#${parent.id}`}`;
        for (const run of text.match(/[A-Za-z]{3,}/gu) ?? []) {
          if (!allowed(run)) {
            found.push({ element: name, text, problem: `Latin run "${run}"` });
          }
        }
        if (czech.test(text)) {
          found.push({ element: name, text, problem: "Czech letter" });
        }
      };
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const text = (node.textContent ?? "").trim();
        const parent = node.parentElement;
        if (text !== "" && parent !== null && shown(parent)) {
          check(parent, text);
        }
      }
      return found;
    }, LATIN_ALLOW_LIST);
  }
}
