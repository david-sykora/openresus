import { expect } from "@playwright/test";

import { ControlPanelPage } from "./control-panel.page.js";

import type { PageBox } from "../support/layout-checks.js";
import type { Locator, Page } from "@playwright/test";

/** The box of a channel of the desk on the page. */
export interface ChannelBox {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The keys of the channels of the desk in the order they stand in (MX-40). */
export type DeskRowKey = "hr" | "spo2" | "bp" | "etco2" | "rr" | "temperature";

/** The parts of the head of a channel, which both layouts draw in this order (MX-46, MX-61, MX-67). */
export type DeskRowPart = "sensor" | "nameRow" | "value" | "note";

/** The place of a part of the head among the children of a channel (1 is the first). */
function headPlace(part: DeskRowPart): number {
  switch (part) {
    case "sensor":
      return 1;
    case "nameRow":
      return 2;
    case "value":
      return 3;
    case "note":
      return 4;
  }
}

/** How many parts the head has: what stands after them is the lines of the faders. */
const HEAD_PARTS = 4;

/** The name of the disclosures "Advanced". */
const ADVANCED = /^(Advanced|Pokročilé|Додатково)$/u;

/**
 * The rhythm column and the mixing desk of the run screen. Selectors prefer role and accessible name
 * (TE-11).
 */
export class PatientTabPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /**
   * Shows the run screen, which has the rhythm column and the mixing desk (MX-90): there is no view
   * to switch to, so it closes a dialog, a panel or the frame that is open.
   */
  public async showScreen(): Promise<void> {
    await new ControlPanelPage(this.page).showScreen();
  }

  /**
   * The disclosure of the quick rhythms: the bar "Change rhythm" from 700 px, the button "Change"
   * below it (MX-30).
   */
  public rhythmsToggle(): Locator {
    return this.page
      .getByRole("button", { name: /^(Change rhythm|Změnit rytmus|Змінити ритм)/u })
      .or(this.page.getByRole("button", { name: /^(Change|Změnit|Змінити)$/u }));
  }

  /** Opens "Change rhythm" unless it is open already, and waits for the tiles (MX-30). */
  public async openRhythms(): Promise<void> {
    const toggle = this.rhythmsToggle();
    if ((await toggle.getAttribute("aria-expanded")) !== "true") {
      await toggle.click();
    }
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  }

  /** Quick-rhythm tile by its catalogue label (the rhythms must be open); the tile's name continues with the rate range. */
  public rhythmButton(label: string | RegExp): Locator {
    const tiles = this.page
      .getByRole("group", { name: /^(Change rhythm|Změnit rytmus|Змінити ритм)$/u })
      .getByRole("button");
    return typeof label === "string"
      ? tiles.filter({ has: this.page.getByText(label, { exact: true }) })
      : tiles.filter({ hasText: label });
  }

  /** Opens "Change rhythm" and taps a quick rhythm; the disclosure stays open. */
  public async selectRhythm(label: string | RegExp): Promise<void> {
    await this.openRhythms();
    await this.rhythmButton(label).click();
  }

  /**
   * The disclosure "Advanced" of the rhythm column (MX-32). The desk "Vital signs" has one of the same
   * name (MX-45); the rhythm column comes first in every layout.
   */
  public advancedToggle(): Locator {
    return this.page.getByRole("button", { name: ADVANCED }).first();
  }

  /** Opens "Advanced" of the rhythm column unless it is open already (MX-32). */
  public async openAdvanced(): Promise<void> {
    const toggle = this.advancedToggle();
    if ((await toggle.getAttribute("aria-expanded")) !== "true") {
      await toggle.click();
    }
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  }

  /** The disclosure "Advanced" in the header of the desk "Vital signs" (MX-45). */
  public deskAdvancedToggle(): Locator {
    return this.vitalsCard().getByRole("button", { name: ADVANCED });
  }

  /** Opens "Advanced" of the desk unless it is open already: Shock, Artefacts and, while forced, Measurement (MX-45). */
  public async openDeskAdvanced(): Promise<void> {
    const toggle = this.deskAdvancedToggle();
    if ((await toggle.getAttribute("aria-expanded")) !== "true") {
      await toggle.click();
    }
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  }

  /** Select of the outcome of the next shock, "After the next shock" (SO-08). */
  public nextShockSelect(): Locator {
    return this.page.getByRole("combobox", {
      name: /Outcome of the next shock|Výsledek dalšího výboje/u,
    });
  }

  /** The heading of the section "After the next shock" (SO-08); absent in a session without a monitor that can shock (NT-02). */
  public nextShockSection(): Locator {
    return this.page.getByText(
      /^(After the next shock|Po dalším výboji|Після наступного розряду)$/u,
    );
  }

  /** The card "Vital signs", the only card of the right column in a session without pacing (NT-03). */
  public vitalsCard(): Locator {
    return this.page.getByRole("region", {
      name: /^(Vital signs|Vitální funkce|Життєві показники)$/u,
    });
  }

  /** Preview of the armed outcome of the next shock (SO-08). */
  public nextShockPreview(): Locator {
    return this.page.getByText(/applies to one shock only|platí jen pro 1 výboj/u);
  }

  /** Link that cancels the armed outcome of the next shock (SO-08). */
  public nextShockCancel(): Locator {
    return this.page.getByRole("button", { name: /^(Cancel|Zrušit)$/u });
  }

  /** The quiet "All rhythms…" button under the quick rhythms. */
  public allRhythmsButton(): Locator {
    return this.page.getByRole("button", { name: /^(All rhythms|Všechny rytmy|Усі ритми)/u });
  }

  /** The dialog with the whole rhythm catalogue (MX-31). */
  public allRhythmsDialog(): Locator {
    return this.page.getByRole("dialog", { name: /^(All rhythms|Všechny rytmy|Усі ритми)/u });
  }

  /** Applies a rhythm from "All rhythms…": opens "Change rhythm" and the dialog and taps the tile, which closes it. */
  public async applyFromAllRhythms(name: RegExp): Promise<void> {
    await this.openRhythms();
    await this.allRhythmsButton().click();
    const dialog = this.allRhythmsDialog();
    await dialog.getByRole("button", { name }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  /** The select "Change over" in the header of the desk (MX-39). */
  public changeTimeSelect(): Locator {
    return this.vitalsCard().getByRole("combobox", { name: /^(Change over|Změna|Зміна)$/u });
  }

  /** Chooses an option of the select "Change over" by its label, for example `30 s`, `Immediate` or `Custom…` (MX-39). */
  public async setChangeTime(label: string): Promise<void> {
    await this.changeTimeSelect().selectOption({ label });
  }

  /** The chosen option of the select "Change over": a preset, or the custom time with a pencil, "1:05 ✎" (MX-39). */
  public changeTimeShown(): Locator {
    return this.changeTimeSelect().locator("option:checked");
  }

  /** The dialog "Custom change duration" (MD-05). */
  public customChangeDialog(): Locator {
    return this.page.getByRole("dialog", {
      name: /^(Custom change duration|Vlastní délka změny|Власна тривалість зміни)$/u,
    });
  }

  /** The − of SpO2 ("Decrease SpO2"). */
  public spo2Decrease(): Locator {
    return this.page.getByRole("button", { name: /^(Decrease SpO2|Snížit SpO2|Зменшити SpO2)$/u });
  }

  /** The + of SpO2 ("Increase SpO2"). */
  public spo2Increase(): Locator {
    return this.page.getByRole("button", { name: /^(Increase SpO2|Zvýšit SpO2|Збільшити SpO2)$/u });
  }

  /** A card of the tab by its heading, for example `Current rhythm` or `Vital signs`. */
  public card(name: RegExp): Locator {
    return this.page.getByRole("region", { name });
  }

  /** The rhythm card "Patient rhythm" (MX-29). */
  public rhythmCard(): Locator {
    return this.card(/^(Patient rhythm|Rytmus pacienta|Ритм пацієнта)$/u);
  }

  /** The words that say the patient has a pulse (MX-29). */
  public perfusionYes(): Locator {
    return this.rhythmCard().getByText(
      /^(Patient has a pulse|Pacient má pulz|У пацієнта є пульс)$/u,
    );
  }

  /** The words that say the patient has no pulse (MX-29). */
  public perfusionNo(): Locator {
    return this.rhythmCard().getByText(/^(No pulse|Bez pulzu|Без пульсу)$/u);
  }

  /** "Deepen shock" or "Ease shock" in "Advanced" of the desk, which must be open (MX-45). */
  public shockButton(kind: "deepen" | "ease"): Locator {
    return this.page.getByRole("button", {
      name: kind === "deepen" ? /Deepen shock|Prohloubit šok/u : /Ease shock|Zmírnit šok/u,
    });
  }

  /** The "Stable" or "Unstable" option of the state control of the rhythm card (MX-29). */
  public stability(label: "Stable" | "Unstable"): Locator {
    return this.rhythmCard()
      .getByRole("radiogroup", {
        name: /^(State of the vital signs|Stav vitálních funkcí|Стан життєвих показників)$/u,
      })
      .getByRole("radio", { name: label, exact: true });
  }

  /** A channel of the desk by its name, for example `SpO2`, `NIBP` or `Temp` (MX-40). */
  public channel(name: string): Locator {
    return this.vitalsCard().getByRole("group", { name, exact: true });
  }

  /** A channel of the desk by its key, in every language (MX-121..MX-129). */
  public deskRow(key: DeskRowKey): Locator {
    return this.vitalsCard().locator(`[role="group"][data-key="${key}"]`);
  }

  /** A part of the head of a channel: the sensor card, the name row, the value button or the note. */
  public rowPart(key: DeskRowKey, part: DeskRowPart): Locator {
    return this.deskRow(key).locator(`xpath=./*[${String(headPlace(part))}]`);
  }

  /** What stands under the head of a channel: its lines of faders and, last, the row of "Force value". */
  public rowLines(key: DeskRowKey): Locator {
    return this.deskRow(key).locator(`xpath=./*[position() > ${String(HEAD_PARTS)}]`);
  }

  /** The parts of a line of faders, in the order they stand in: −, the letter S or D, the fader, +. */
  public lineParts(line: Locator): Locator {
    return line.locator("xpath=./*");
  }

  /** The − buttons of a channel (one, two for NIBP), in any language (MX-41). */
  public decreaseButtons(key: DeskRowKey): Locator {
    return this.deskRow(key).getByRole("button", { name: /^(Decrease|Snížit|Зменшити) / });
  }

  /** The + buttons of a channel (one, two for NIBP), in any language (MX-41). */
  public increaseButtons(key: DeskRowKey): Locator {
    return this.deskRow(key).getByRole("button", { name: /^(Increase|Zvýšit|Збільшити) / });
  }

  /** The box of every fader of a channel: what stands between its − and its + (MX-124). */
  public faderBoxes(key: DeskRowKey): Locator {
    return this.deskRow(key).getByRole("slider").locator("xpath=..");
  }

  /**
   * The target of a sliders icon: the area of its pseudo element, which has no element of its own
   * (MX-67, MX-127). The icon is not positioned, so the area is placed against the name row.
   */
  public async advancedTarget(target: AdvancedTarget): Promise<PageBox> {
    return this.advancedIcon(target).evaluate((button): PageBox => {
      const holder = button instanceof HTMLElement ? button.offsetParent : null;
      if (holder === null) {
        throw new Error("The sliders icon has no positioned ancestor");
      }
      const area = getComputedStyle(button, "::after");
      const box = holder.getBoundingClientRect();
      return {
        x: box.x + Number.parseFloat(area.left),
        y: box.y + Number.parseFloat(area.top),
        width: Number.parseFloat(area.width),
        height: Number.parseFloat(area.height),
      };
    });
  }

  /** The boxes of the six channels in the order they stand in (`hr`, `spo2`, `bp`, `etco2`, `rr`, `temperature`) (MX-40, MX-46). */
  public async channelBoxes(): Promise<readonly ChannelBox[]> {
    return this.vitalsCard()
      .locator('[role="group"][data-key]')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            key: node.getAttribute("data-key") ?? "",
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
          };
        }),
      );
  }

  /** Whether the column that holds the desk scrolls: its content is higher than its box (MX-46). */
  public async deskScrolls(): Promise<boolean> {
    return this.vitalsCard()
      .locator("xpath=..")
      .evaluate((column) => column.scrollHeight > column.clientHeight + 1);
  }

  /** The value button of a channel, the way to its exact entry (MX-44); its name is "Enter <name>, <value> <unit>". */
  public valueButton(name: string): Locator {
    return this.channel(name).getByRole("button", { name: /^(Enter|Zadat|Ввести) / });
  }

  /** The slider of a channel by its name "<name> <unit>", for example `SpO2 %` or `Systolic mmHg`. */
  public slider(name: string): Locator {
    return this.vitalsCard().getByRole("slider", { name, exact: true });
  }

  /** The marker of the target of a running change on a channel; absent while no change runs (MX-117). */
  public faderTarget(channelName: string): Locator {
    return this.channel(channelName).getByTestId("fader-target");
  }

  /** How far the fill and the handle of a fader stand on its track, from 0 to 1 (MX-117). */
  public async faderFraction(name: string): Promise<number> {
    return this.slider(name)
      .locator(":scope > div")
      .evaluate((track): number => Number(track.style.getPropertyValue("--fader-fraction")));
  }

  /** How far the marker of the target of a fader stands on its track, from 0 to 1 (MX-117). */
  public async faderTargetFraction(name: string): Promise<number> {
    return this.slider(name)
      .locator(":scope > div")
      .evaluate((track): number => Number(track.style.getPropertyValue("--fader-target-fraction")));
  }

  /** "Force value" in place of − and + on a channel (VO-03, MX-42). */
  public forceButton(channel: Locator): Locator {
    return channel.getByRole("button", {
      name: /^(Force value|Vynutit hodnotu|Примусове значення)$/u,
    });
  }

  /** "Back to automatic" in the row Measurement of "Advanced" of the desk, while the measurement is forced (VO-03, MX-45). */
  public automaticButton(): Locator {
    return this.vitalsCard().getByRole("button", {
      name: /^(Back to automatic|Zpět na automat|Повернутися до автоматичного)$/u,
    });
  }

  /** The choice "Immediate | Prepare and send" in the header of the desk (MX-53). */
  public modeGroup(): Locator {
    return this.vitalsCard().getByRole("radiogroup", {
      name: /^(Mode of changes|Režim změn|Режим змін)$/u,
    });
  }

  /** One option of the mode choice: `now` is "Immediate", `prepare` is "Prepare and send" (MX-53). */
  public modeOption(mode: "now" | "prepare"): Locator {
    return this.modeGroup().getByRole("radio", {
      name:
        mode === "now"
          ? /^(Immediate|Ihned|Негайно)$/u
          : /^(Prepare and send|Připravit a odeslat|Підготувати)$/u,
    });
  }

  /** Chooses the mode of the desk and waits until it is the chosen one (MX-53). */
  public async chooseMode(mode: "now" | "prepare"): Promise<void> {
    await this.modeOption(mode).click();
    await expect(this.modeOption(mode)).toHaveAttribute("aria-checked", "true");
  }

  /** The bar under the header of the desk while drafts exist: "2 unsent changes", Discard changes, Send (MX-56). */
  public draftBar(): Locator {
    return this.vitalsCard().getByRole("group", {
      name: /^(Unsent changes|Neodeslané změny|Невідправлені зміни)$/u,
    });
  }

  /** "Send" of the bar (MX-56). */
  public sendDrafts(): Locator {
    return this.draftBar().getByRole("button", { name: /^(Send|Odeslat|Надіслати)$/u });
  }

  /** "Discard changes" of the bar, "Discard" on the phone; its name is the same (MX-56). */
  public discardDrafts(): Locator {
    return this.draftBar().getByRole("button", {
      name: /^(Discard changes|Zrušit změny|Скасувати зміни)$/u,
    });
  }

  /** The dialog that asks what to do with the drafts when the mode goes back to Immediate (MX-58). */
  public switchDialog(): Locator {
    return this.page.getByRole("dialog", {
      name: /^(You have unsent changes|Máte neodeslané změny|Є невідправлені зміни)$/u,
    });
  }

  /** The neutral toast that says why the drafts were discarded (MX-57). */
  public discardNotice(): Locator {
    return this.page.getByRole("status").filter({
      hasText:
        /^(Unsent changes discarded|Neodeslané změny zahozeny|Невідправлені зміни скасовано)/u,
    });
  }

  /** A − or + of a channel, "Increase HR" (MX-41). */
  public stepButton(channelName: string, direction: "increase" | "decrease"): Locator {
    return this.channel(channelName).getByRole("button", {
      name:
        direction === "increase"
          ? /^(Increase|Zvýšit|Збільшити) /u
          : /^(Decrease|Snížit|Зменшити) /u,
    });
  }

  /**
   * Drafts a value through the exact entry of a single-value channel: opens the entry, types the
   * number and presses "Prepare" (MX-54).
   */
  public async draftBy(channelName: string, value: string): Promise<void> {
    await this.valueButton(channelName).click();
    const dialog = this.page.getByRole("dialog");
    await dialog.getByRole("textbox").fill(value);
    await dialog.getByRole("button", { name: /^(Prepare|Připravit|Підготувати)$/u }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  /**
   * Drafts NIBP through the exact entry with two fields: the systolic and the diastolic pressure
   * (MX-54); `name` is the name of the channel in the language of the page.
   */
  public async draftPressure(systolic: string, diastolic: string, name = "NIBP"): Promise<void> {
    await this.valueButton(name).click();
    const dialog = this.page.getByRole("dialog");
    await dialog.getByRole("textbox").nth(0).fill(systolic);
    await dialog.getByRole("textbox").nth(1).fill(diastolic);
    await dialog.getByRole("button", { name: /^(Prepare|Připravit|Підготувати)$/u }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  /** The block "Myocardial ischemia" of "Advanced" (MX-32; the section is there once "Advanced" is open). */
  public ischemiaSection(): Locator {
    return this.card(/^(Myocardial ischemia|Ischemie myokardu|Ішемія міокарда)$/u);
  }

  /** The select "Pattern" (IC-02). */
  public ischemiaPattern(): Locator {
    return this.ischemiaSection().getByRole("combobox", { name: /^(Pattern|Vzor|Картина)$/u });
  }

  /** The select "Stage" (IC-04). */
  public ischemiaStage(): Locator {
    return this.ischemiaSection().getByRole("combobox", { name: /^(Stage|Stadium|Стадія)$/u });
  }

  /** The ST value stepper, "ST elevation (V3)" or "ST depression (V3)" (IC-03). */
  public ischemiaStValue(): Locator {
    return this.ischemiaSection().getByRole("group", {
      name: /^(ST (elevation|depression)|Elevace ST|Deprese ST) \(/u,
    });
  }

  /** The row "Pacing · threshold 70 mA · …" of "Advanced" that opens the Pacing dialog (MX-32). */
  public pacingRow(): Locator {
    return this.page.getByRole("button", {
      name: /^(Pacing|Stimulace|Стимуляція) · (threshold|práh|поріг) /u,
    });
  }

  /** The switch of a sensor on top of its channel in the desk: ECG leads, SpO2 probe, cuff, capnography, temperature probe (MX-61). */
  public sensor(kind: SensorName): Locator {
    return this.vitalsCard().getByRole("switch", { name: sensorNameOf(kind) });
  }

  /** The switch of the pads card, "attached" / "not attached" (MX-66). */
  public padsSwitch(): Locator {
    return this.vitalsCard().getByRole("switch", {
      name: /^(attached|not attached|nalepeny|nenalepeny|наклеєні|не наклеєні)$/u,
    });
  }

  /** The pads card beside the channels (MX-66). */
  public padsCard(): Locator {
    return this.vitalsCard().getByRole("group", { name: /^(Pads|Elektrody|Електроди)$/u });
  }

  /** The sliders icon "Advanced: <name>" of a channel or of the pads card (MX-67). */
  public advancedIcon(target: AdvancedTarget): Locator {
    return this.vitalsCard().getByRole("button", { name: advancedNameOf(target) });
  }

  /** The ECG leads dialog, opened by the ECG switch or by the icon of HR (MX-63, MX-64). */
  public ecgDialog(): Locator {
    return this.page.getByRole("dialog", { name: /^(ECG leads|EKG svody|Відведення ЕКГ)$/u });
  }

  /** The cable radio of the ECG dialog (MX-64). */
  public ecgCable(label: string | RegExp): Locator {
    return this.ecgDialog().getByRole("radio", { name: label });
  }

  /** The tile of an electrode in the ECG dialog (MX-64). */
  public electrode(name: string | RegExp): Locator {
    return this.ecgDialog().getByRole("button", { name });
  }

  /** "Apply" of the ECG dialog (MX-64). */
  public ecgApply(): Locator {
    return this.ecgDialog().getByRole("button", { name: /^(Apply|Použít|Застосувати)$/u });
  }

  /** "Cancel" of the ECG dialog (MX-64). */
  public ecgCancel(): Locator {
    return this.ecgDialog().getByRole("button", { name: /^(Cancel|Zrušit|Скасувати)$/u });
  }

  /** Turns the ECG on with a cable: the switch opens the dialog, the cable is chosen and applied (MX-63). */
  public async connectEcg(cable: string | RegExp): Promise<void> {
    await this.sensor("ecg").click();
    await this.ecgCable(cable).click();
    await this.ecgApply().click();
    await this.ecgDialog().waitFor({ state: "hidden" });
  }
}

/** The sensors that have a switch on the desk. */
export type SensorName = "ecg" | "spo2" | "cuff" | "capnography" | "temperature";

/** What the sliders icons are for: the channels with advanced settings and the pads card. */
export type AdvancedTarget = "ecg" | "nibp" | "pads";

/** The names of the switches in the three languages. */
function sensorNameOf(kind: SensorName): RegExp {
  switch (kind) {
    case "ecg":
      return /^(ECG leads|EKG svody|Відведення ЕКГ)$/u;
    case "spo2":
      return /^(SpO₂ probe|Čidlo SpO₂|Датчик SpO₂)$/u;
    case "cuff":
      return /^(Cuff|Manžeta|Манжета)$/u;
    case "capnography":
      return /^(Capnography|Kapnometrie|Капнографія)$/u;
    case "temperature":
      return /^(Temperature probe|Teplotní čidlo|Датчик температури)$/u;
  }
}

/** The names of the sliders icons in the three languages. */
function advancedNameOf(target: AdvancedTarget): RegExp {
  switch (target) {
    case "ecg":
      return /^(Advanced|Pokročilé|Додатково): (HR|TF|ЧСС)$/u;
    case "nibp":
      return /^(Advanced|Pokročilé|Додатково): (NIBP|TK|АТ)$/u;
    case "pads":
      return /^(Advanced|Pokročilé|Додатково): (Defibrillation pads|Defibrilační elektrody|Дефібриляційні електроди)$/u;
  }
}
