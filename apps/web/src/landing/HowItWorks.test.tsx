import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { HowItWorks } from "./HowItWorks.js";
import { LandingHowItWorks } from "./LandingHowItWorks.js";
import HOW_CSS from "./LandingHowItWorks.module.css?raw";
import { FakeImage, installPictureFakes, showEverything } from "./picture.test-support.js";

afterEach(() => {
  cleanup();
});

function steps(): readonly HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>("ol > li")];
}

function featuresOf(step: HTMLElement): readonly (string | null)[] {
  return [...step.querySelectorAll("ul > li")].map((item) => item.textContent);
}

/** Whether the picture button of a step is followed by its selector inside the media block. */
function pictureBeforeSelector(step: HTMLElement | undefined): boolean {
  const media = step?.children[2];
  const button = media?.querySelector("button[aria-label='Enlarge picture']");
  const group = media?.querySelector("[role='radiogroup']");
  if (button === null || button === undefined || group === null || group === undefined) {
    return false;
  }
  return (button.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

describe("the opened region", () => {
  it("LL-20 LL-43 holds the heading for assistive technology, the intro paragraph, the ordered list of the four steps and the closing block, in this order", () => {
    render(() => <LandingHowItWorks />);
    const region = document.body.firstElementChild?.firstElementChild;
    const blocks = [...(region?.children ?? [])];
    expect(blocks.map((block) => block.tagName)).toEqual(["H2", "P", "OL", "DIV"]);
    expect(blocks[0]?.textContent).toBe("How it works");
    expect(blocks[1]?.textContent).toBe(
      "Run a training on this device and connect a tablet, phone or second screen as the monitor. Simulators of patient monitors and defibrillators, free and open source.",
    );
    expect(blocks[3]?.querySelectorAll("p")).toHaveLength(2);
  });

  it("LL-43 the heading of the section can take the focus by a program but is not in the Tab order, and draws nothing", () => {
    render(() => <LandingHowItWorks />);
    const heading = screen.getByRole("heading", { level: 2, name: "How it works" });
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(heading.id).toBe("landing-steps-heading");
    heading.focus();
    expect(document.activeElement).toBe(heading);
    expect(declarationsOf(HOW_CSS, ".heading").get("clip-path")).toBe("inset(50%)");
    expect(declarationsOf(HOW_CSS, ".heading").get("position")).toBe("absolute");
  });

  it("LL-20 LL-11 ends with the licence sentence and the medical disclaimer, and nothing else", () => {
    render(() => <LandingHowItWorks />);
    const closing = document.querySelector("ol")?.nextElementSibling;
    expect([...(closing?.children ?? [])].map((line) => line.textContent)).toEqual([
      "OpenResus is open source under GPL-3.0-only.",
      "OpenResus is a tool for training in acute care. It is not a medical device and must never be used for patient care.",
    ]);
    expect(closing?.querySelector("a")).toBeNull();
  });
});

describe("HowItWorks steps", () => {
  it("LL-21 draws one ordered list of four items, each with an h3, and the number circle hidden from readers", () => {
    render(() => <HowItWorks />);
    expect(document.querySelectorAll("ol")).toHaveLength(1);
    const items = steps();
    expect(items).toHaveLength(4);
    expect(
      items.map((item) => within(item).getByRole("heading", { level: 3 }).textContent),
    ).toEqual(["Create a training", "Connect the monitor", "Run the scenario", "Debrief"]);
    const circles = items.map((item) => item.querySelector("span[aria-hidden='true']"));
    expect(circles.map((circle) => circle?.textContent)).toEqual(["1", "2", "3", "4"]);
    expect(
      items.map(
        (item) => item.querySelector("span[aria-hidden='true']")?.nextElementSibling?.tagName,
      ),
    ).toEqual(["H3", "H3", "H3", "H3"]);
  });

  it("LL-21 puts the heading, the sentence, the picture with its selector and the bullets in this order, so the Tab order is the picture, then the selector", () => {
    render(() => <HowItWorks />);
    for (const item of steps()) {
      const parts = [...item.children].map((child) => child.tagName);
      expect(parts).toEqual(["DIV", "P", "DIV", "UL"]);
    }
    const [create, connect, run, debrief] = steps();
    for (const item of [connect, run]) {
      expect(pictureBeforeSelector(item)).toBe(true);
    }
    expect(create?.querySelector("[role='radiogroup']")).toBeNull();
    expect(debrief?.querySelector("[role='radiogroup']")).toBeNull();
  });

  it("LL-21 draws no card, no rail and no timeline dot", () => {
    render(() => <HowItWorks />);
    expect(document.querySelector("section")).toBeNull();
    expect(document.querySelector("ul svg")).toBeNull();
  });

  it("LL-23 gives every step its sentence, step 3 with 'on this device'", () => {
    render(() => <HowItWorks />);
    const leads = steps().map((item) => item.querySelector(":scope > p")?.textContent);
    expect(leads).toEqual([
      "Create a training, then choose a scenario.",
      "Open the monitor on a tablet, phone or any second screen: with the code, the QR code or the link, and choose the monitor model.",
      "On this device control the patient in the control panel and record events.",
      "After the run review the course in Debriefing.",
    ]);
  });

  it("LL-23 lists the bullets of each step in the order of the design, plain bullets without an icon", () => {
    render(() => <HowItWorks />);
    const [create, connect, run, debrief] = steps();
    expect(featuresOf(create ?? document.body)).toEqual([
      "Choose from several high-fidelity monitor simulators",
      "Pick a setup profile and a ready-made scenario",
      "Scenarios in English, Czech and Ukrainian",
    ]);
    expect(featuresOf(connect ?? document.body)).toEqual([
      "Responsive, ideal for tablets and phones",
      "Optimised for touch displays",
      "Configurable layout",
      "Control from several devices at once",
    ]);
    expect(featuresOf(run ?? document.body)).toEqual([
      "ECG",
      "NIBP",
      "Pacing",
      "Cardioversion",
      "Manual & AED mode",
      "CO₂",
      "Temperature",
      "Alarms",
      "Many rhythms, pathologies and artefacts",
    ]);
    expect(featuresOf(debrief ?? document.body)).toEqual([
      "Prepare your scenario in advance",
      "Review the event timeline with automatic events",
      "Key times: to CPR, first shock, adrenaline, ROSC",
      "Task results by scenario phase, with deadlines",
    ]);
    expect(document.querySelectorAll("ul > li")).toHaveLength(20);
    expect(document.querySelectorAll("ul svg")).toHaveLength(0);
  });
});

describe("HowItWorks pictures", () => {
  beforeEach(() => {
    installPictureFakes();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** The image of the picture button of a step, counted from 1. */
  function imageOf(step: number): HTMLImageElement {
    const image = steps()
      .at(step - 1)
      ?.querySelector("img");
    if (image === null || image === undefined) {
      throw new Error(`Step ${String(step)} has no image.`);
    }
    return image;
  }

  it("LL-29 LN-21 gives every picture a meaningful alt, a size, srcset, async decoding and lazy loading with no eager one", () => {
    render(() => <HowItWorks />);
    showEverything();
    const images = screen.getAllByRole("img", { hidden: true });
    expect(images).toHaveLength(4);
    for (const image of images) {
      expect((image.getAttribute("alt") ?? "").length).toBeGreaterThan(20);
      expect(image.getAttribute("loading")).toBe("lazy");
      expect(image.getAttribute("decoding")).toBe("async");
      expect(image.getAttribute("srcset")).toMatch(/-640\S*\.webp 640w, \S+-1280\S*\.webp 1280w$/u);
      expect(image.getAttribute("srcset")).not.toContain("1800");
      expect(image.getAttribute("src")).toMatch(/-640\S*\.webp$/u);
      expect(image.getAttribute("sizes")).toContain("(min-width: 1100px)");
    }
  });

  it("LL-29 gives the view pictures 1280 x 800 and the device pictures their own proportions", () => {
    render(() => <HowItWorks />);
    const sizes = screen
      .getAllByRole("img", { hidden: true })
      .map((image) => `${image.getAttribute("width") ?? ""}x${image.getAttribute("height") ?? ""}`);
    expect(sizes).toEqual(["1280x800", "1280x908", "1280x800", "1280x800"]);
  });

  it("LL-29 asks for no file until a picture is in view", () => {
    render(() => <HowItWorks />);
    for (const image of screen.getAllByRole("img", { hidden: true })) {
      expect(image.getAttribute("src")).toBeNull();
    }
    showEverything();
    for (const image of screen.getAllByRole("img", { hidden: true })) {
      expect(image.getAttribute("src")).not.toBeNull();
    }
  });

  it("LL-24 LL-25 puts the 44 px magnifier badge, hidden from readers, in every picture button, and no window bar in the frames", () => {
    render(() => <HowItWorks />);
    const buttons = screen.getAllByRole("button", { name: "Enlarge picture" });
    expect(buttons).toHaveLength(4);
    for (const button of buttons) {
      const badge = button.querySelector("[data-badge='magnifier']");
      expect(badge?.getAttribute("aria-hidden")).toBe("true");
      expect(badge?.querySelector("svg")).not.toBeNull();
    }
    for (const frame of document.querySelectorAll("figure")) {
      expect(frame.firstElementChild?.tagName).toBe("BUTTON");
      // The badge is the only decoration inside a frame: no bar, no lamps.
      expect(frame.querySelectorAll("[aria-hidden='true']")).toHaveLength(1);
    }
    expect(document.querySelectorAll("figure")).toHaveLength(3);
  });

  it("LL-26 shows MonitorC3 first and switches to MonitorL15, MonitorB8, MonitorD3 and MonitorG1 without changing the box", () => {
    render(() => <HowItWorks />);
    showEverything();
    const group = screen.getByRole("radiogroup", { name: "Monitor model" });
    expect(
      within(group)
        .getAllByRole("radio")
        .map((radio) => radio.textContent),
    ).toEqual(["MonitorC3", "MonitorL15", "MonitorB8", "MonitorD3", "MonitorG1"]);
    expect(
      within(group).getByRole("radio", { name: "MonitorC3" }).getAttribute("aria-checked"),
    ).toBe("true");
    const box = document.getElementById("landing-device-box");
    const image = imageOf(2);
    expect(image.getAttribute("alt")).toBe(
      "The simulated MonitorC3 showing the monitoring screen of a patient after return of circulation",
    );
    expect(image.getAttribute("src")).toContain("monitor-c3-device-640");
    for (const model of ["l15", "b8", "d3", "g1"]) {
      const name = `Monitor${model.toUpperCase()}`;
      fireEvent.click(within(group).getByRole("radio", { name }));
      // The picture on screen stays until the new one has loaded.
      expect(image.getAttribute("src")).toContain("monitor-c3-device-640");
      FakeImage.created.at(-1)?.finish();
      expect(image.getAttribute("src")).toContain(`monitor-${model}-device-640`);
      expect(image.getAttribute("alt")).toContain(name);
      expect(within(group).getByRole("radio", { name }).getAttribute("aria-checked")).toBe("true");
      expect(document.getElementById("landing-device-box")).toBe(box);
      expect(box?.querySelectorAll("img")).toHaveLength(1);
      // The next option starts from the picture that is on screen now.
      fireEvent.click(within(group).getByRole("radio", { name: "MonitorC3" }));
      FakeImage.created.at(-1)?.finish();
    }
  });

  it("LL-27 MX-111 offers Patient, Monitor and Scenario, Patient first, and switches the picture and its alt text only", () => {
    render(() => <HowItWorks />);
    showEverything();
    const group = screen.getByRole("radiogroup", { name: "Part of the control panel" });
    expect(
      within(group)
        .getAllByRole("radio")
        .map((radio) => radio.textContent),
    ).toEqual(["Patient", "Monitor", "Scenario"]);
    expect(within(group).getByRole("radio", { name: "Patient" }).getAttribute("aria-checked")).toBe(
      "true",
    );
    const image = imageOf(3);
    const sources = new Set<string | null>([image.getAttribute("src")]);
    for (const name of ["Monitor", "Scenario"]) {
      fireEvent.click(within(group).getByRole("radio", { name }));
      FakeImage.created.at(-1)?.finish();
      sources.add(image.getAttribute("src"));
      expect(image.getAttribute("width")).toBe("1280");
      expect(image.getAttribute("height")).toBe("800");
    }
    expect(sources.size).toBe(3);
    expect(image.getAttribute("alt")).toBe(
      "The control panel, the Tasks panel: the phase after the third shock with its tasks and the transitions the instructor decides",
    );
  });

  it("LL-28 LN-22 hovering or focusing an option asks for the picture of that option once, and choosing it asks for nothing more", () => {
    render(() => <HowItWorks />);
    showEverything();
    const devices = screen.getByRole("radiogroup", { name: "Monitor model" });
    const l15 = within(devices).getByRole("radio", { name: "MonitorL15" });
    const before = FakeImage.created.length;
    fireEvent.pointerEnter(l15);
    expect(FakeImage.created).toHaveLength(before + 1);
    expect(FakeImage.created.at(-1)?.srcset).toContain("monitor-l15-device-640");
    fireEvent.pointerEnter(l15);
    fireEvent.focus(l15);
    expect(FakeImage.created).toHaveLength(before + 1);
    fireEvent.focus(within(devices).getByRole("radio", { name: "MonitorB8" }));
    expect(FakeImage.created).toHaveLength(before + 2);
    expect(FakeImage.created.at(-1)?.srcset).toContain("monitor-b8-device-640");
    fireEvent.focus(within(devices).getByRole("radio", { name: "MonitorD3" }));
    expect(FakeImage.created).toHaveLength(before + 3);
    expect(FakeImage.created.at(-1)?.srcset).toContain("monitor-d3-device-640");
    fireEvent.focus(within(devices).getByRole("radio", { name: "MonitorG1" }));
    expect(FakeImage.created).toHaveLength(before + 4);
    expect(FakeImage.created.at(-1)?.srcset).toContain("monitor-g1-device-640");
    const views = screen.getByRole("radiogroup", { name: "Part of the control panel" });
    fireEvent.focus(within(views).getByRole("radio", { name: "Monitor" }));
    expect(FakeImage.created).toHaveLength(before + 5);
    expect(FakeImage.created.at(-1)?.srcset).toContain("panel-devices-dark-en-640");
  });

  it("LL-28 moves the choice of a selector with the arrow keys, Home and End, wrapping at the ends, and gives the tab stop to the chosen option", () => {
    render(() => <HowItWorks />);
    const group = screen.getByRole("radiogroup", { name: "Part of the control panel" });
    const checked = (): string | undefined =>
      within(group)
        .getAllByRole("radio")
        .find((radio) => radio.getAttribute("aria-checked") === "true")?.textContent ?? undefined;
    const stops = (): readonly (string | null)[] =>
      within(group)
        .getAllByRole("radio")
        .filter((radio) => radio.tabIndex === 0)
        .map((radio) => radio.textContent);
    expect(stops()).toEqual(["Patient"]);
    within(group).getByRole("radio", { name: "Patient" }).focus();
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(checked()).toBe("Monitor");
    expect(stops()).toEqual(["Monitor"]);
    expect(document.activeElement?.textContent).toBe("Monitor");
    fireEvent.keyDown(group, { key: "End" });
    expect(checked()).toBe("Scenario");
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(checked()).toBe("Patient");
    fireEvent.keyDown(group, { key: "ArrowLeft" });
    expect(checked()).toBe("Scenario");
    fireEvent.keyDown(group, { key: "Home" });
    expect(checked()).toBe("Patient");
  });

  it("LL-28 moves the choice of the model selector with the arrow keys, Home and End over five options", () => {
    render(() => <HowItWorks />);
    const group = screen.getByRole("radiogroup", { name: "Monitor model" });
    const checked = (): string | undefined =>
      within(group)
        .getAllByRole("radio")
        .find((radio) => radio.getAttribute("aria-checked") === "true")?.textContent ?? undefined;
    within(group).getByRole("radio", { name: "MonitorC3" }).focus();
    fireEvent.keyDown(group, { key: "ArrowDown" });
    expect(checked()).toBe("MonitorL15");
    fireEvent.keyDown(group, { key: "End" });
    expect(checked()).toBe("MonitorG1");
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(checked()).toBe("MonitorC3");
    fireEvent.keyDown(group, { key: "ArrowUp" });
    expect(checked()).toBe("MonitorG1");
    fireEvent.keyDown(group, { key: "Home" });
    expect(checked()).toBe("MonitorC3");
  });
});

describe("the texts of steps 1 and 2 follow the setup", () => {
  interface StepTexts {
    readonly locale: "cs" | "en" | "uk";
    readonly create: string;
    readonly connect: string;
    readonly picture: string;
  }
  const TEXTS: readonly StepTexts[] = [
    {
      locale: "cs",
      create: "Založte trénink a zvolte scénář.",
      connect:
        "Otevřete monitor na tabletu, telefonu nebo jakékoli druhé obrazovce: kódem, QR kódem nebo odkazem a zvolte model monitoru.",
      picture:
        "Stránka Příprava tréninku se zvoleným scénářem Anafylaxe a kódem pro monitory účastníků",
    },
    {
      locale: "en",
      create: "Create a training, then choose a scenario.",
      connect:
        "Open the monitor on a tablet, phone or any second screen: with the code, the QR code or the link, and choose the monitor model.",
      picture:
        "The Training setup page with the scenario Anaphylaxis chosen and the code for the participants' monitors",
    },
    {
      locale: "uk",
      create: "Створіть тренування, потім оберіть сценарій.",
      connect:
        "Відкрийте монітор на планшеті, телефоні або будь-якому другому екрані: за кодом, QR-кодом чи посиланням, і оберіть модель монітора.",
      picture:
        "Сторінка «Налаштування тренування» з обраним сценарієм «Анафілаксія» і кодом для моніторів учасників",
    },
  ];

  it.each(TEXTS)(
    "says the two step texts and the alt text of the step 1 picture in $locale",
    (texts) => {
      const { t } = createTranslator({ locale: texts.locale, catalogues });
      expect(t("landing.steps.create")).toBe(texts.create);
      expect(t("landing.steps.connect")).toBe(texts.connect);
      expect(t("landing.steps.pictures.session")).toBe(texts.picture);
    },
  );

  it("names neither the monitor, the profile nor a model card in step 1, in any language", () => {
    for (const locale of ["cs", "en", "uk"] as const) {
      const { t } = createTranslator({ locale, catalogues });
      expect(t("landing.steps.create")).not.toMatch(/profil|profile|профіл|monitor|монітор/iu);
    }
  });
});
