import { expect } from "@playwright/test";

import type { Locator, Page } from "@playwright/test";

/** The setup page "Training setup" and its page More (SX-53..SX-75). */
export class PreparationPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** The title of the page, the only `h1` (SX-55). */
  public heading(): Locator {
    return this.page.getByRole("heading", {
      level: 1,
      name: /^(Training setup|Příprava tréninku|Налаштування тренування)$/u,
    });
  }

  /** The plain header: the link home, the language and the theme (SX-54). */
  public header(): Locator {
    return this.page.locator("header");
  }

  /** The logo tile and the name as one link to the landing page (SX-54). */
  public homeLink(): Locator {
    return this.page.getByRole("link", {
      name: /^OpenResus – (home|úvod|головна)$/u,
    });
  }

  /** "More ⋯" of the title row: opens the page More (SX-55, SX-56). */
  public moreLink(): Locator {
    return this.page.getByRole("button", { name: /^(More|Více|Ще)$/u });
  }

  /** The same control, filled, on the page More: it closes the page (SX-55). */
  public closeMore(): Locator {
    return this.page.getByRole("button", {
      name: /^(Close More, back to the setup|Zavřít Více, zpět na přípravu|Закрити «Ще», назад до налаштування)$/u,
    });
  }

  /** The h1 of the page More (SX-55). */
  public moreHeading(): Locator {
    return this.page.getByRole("heading", { name: /^(More|Více|Ще)$/u, level: 1 });
  }

  /** The toggle "Advanced" of the page More (SX-43). */
  public advanced(): Locator {
    return this.page.getByRole("button", { name: /^(Advanced|Pokročilé|Додатково)$/u });
  }

  /** Opens "Advanced" if it is folded (SX-43); the open state is not remembered, so every visit starts folded. */
  public async openAdvanced(): Promise<void> {
    const toggle = this.advanced();
    if ((await toggle.getAttribute("aria-expanded")) !== "true") {
      await toggle.click();
    }
  }

  /**
   * The shared choice "Factory / ALS training" of "Advanced": one for the whole training, it sets
   * the default profile of every monitor model (SX-43, MP-09).
   */
  public profileChoice(): Locator {
    return this.page.getByRole("radiogroup", {
      name: /^(Monitor setup profile|Profil nastavení monitoru|Профіль налаштувань монітора)$/u,
    });
  }

  /** The option of the shared choice with this name, for example `ALS training` (SX-43). */
  public profileOption(name: string): Locator {
    return this.profileChoice().getByRole("radio", { name });
  }

  /** The choice of the profiles of one connected model, headed by the model name (SX-44). */
  public modelProfiles(model: string): Locator {
    return this.page.getByRole("radiogroup", { name: model });
  }

  /**
   * Opens More and "Advanced" and waits until the shared choice shows `ALS training` as the default
   * of every model: the setup sends it once the session state is known (MP-10), so the journeys
   * that need the profile wait for it here before they leave the setup.
   */
  public async expectAlsDefault(timeout: number): Promise<void> {
    await this.openMore();
    await this.openAdvanced();
    await expect(this.profileOption("ALS training")).toHaveAttribute("aria-checked", "true", {
      timeout,
    });
  }

  /** The read-only field with the control link of the instructor (SX-41). */
  public controlLink(): Locator {
    return this.page.getByRole("textbox", {
      name: /^(Control link|Odkaz na ovládací panel|Посилання для керування)$/u,
    });
  }

  /** The QR code of the control link on the page More (SX-77). */
  public controlQr(): Locator {
    return this.page.getByRole("img", {
      name: /^(QR code: link to the control panel|QR kód: odkaz na ovládací panel|QR-код: посилання на панель керування)$/u,
    });
  }

  /** "Copy link", which says "Copied" for two seconds after a copy (SX-41). */
  public copyControlLinkButton(): Locator {
    return this.page
      .getByRole("button", { name: /^(Copy link|Kopírovat odkaz|Копіювати посилання)$/u })
      .or(this.page.getByRole("button", { name: /^(Copied|Zkopírováno|Скопійовано)$/u }));
  }

  /** The radio group of one unit on the page More, by its name, for example `EtCO2 (capnometry)` (SX-42). */
  public unitChoice(name: string): Locator {
    return this.page.getByRole("radiogroup", { name });
  }

  /** "End training…" of the page More (SX-45). */
  public endTraining(): Locator {
    return this.page.getByRole("button", {
      name: /^(End training…|Ukončit trénink…|Завершити тренування…)$/u,
    });
  }

  /** "About · version and licence" of the page More (SX-46). */
  public aboutLink(): Locator {
    return this.page.getByRole("button", {
      name: /^(About · version and licence|O aplikaci · verze a licence|Про застосунок · версія і ліцензія)$/u,
    });
  }

  /** The heading of the device section while no device has joined, "Connect a device" (SX-57). */
  public connectHeading(): Locator {
    return this.page.getByRole("heading", {
      level: 2,
      name: /^(Connect a device|Připojte zařízení|Підключіть пристрій)$/u,
    });
  }

  /** The heading of the device section once a device has joined, "Participants' devices" (SX-60). */
  public participantsHeading(): Locator {
    return this.page.getByRole("heading", {
      level: 2,
      name: /^(Participants' devices|Zařízení účastníků|Пристрої учасників)$/u,
    });
  }

  /** "waiting to connect": the status of the device section while no device has joined (SX-57). */
  public waitingStatus(): Locator {
    return this.page.getByText(/^(waiting to connect|čeká na připojení|очікує підключення)$/u);
  }

  /** The status blocks of the connected devices, in join order (SX-60). */
  public statusBlocks(): Locator {
    return this.page.locator("[role='status'][data-state]");
  }

  /** The link to the participants' picker, without its scheme, that opens in a new tab (SX-58). */
  public link(): Locator {
    return this.page.getByRole("link", {
      name: /(– open in a new tab|– otevřít v nové kartě|– відкрити в новій вкладці)$/u,
    });
  }

  /** The QR code of the participants' link (SX-57). */
  public qr(): Locator {
    return this.page.getByRole("img", {
      name: /^(QR code: link to join the training|QR kód: odkaz pro připojení k tréninku|QR-код: посилання для підключення до тренування)$/u,
    });
  }

  /** "Copy", which says "Copied" for two seconds after a copy (SX-58). */
  public copyButton(): Locator {
    return this.page
      .getByRole("button", {
        name: /^(Copy|Kopírovat|Копіювати)$/u,
      })
      .or(
        this.page.getByRole("button", {
          name: /^(Copied|Zkopírováno|Скопійовано)$/u,
        }),
      );
  }

  /** "QR and link": folds and unfolds the code block (SX-60). */
  public showQr(): Locator {
    return this.page.getByRole("button", {
      name: /^(QR and link|QR a odkaz|QR і посилання)$/u,
    });
  }

  /** "Open control panel": the one ink button (SX-69). */
  public openControl(): Locator {
    return this.page.getByRole("button", {
      name: /^(Open control panel|Otevřít ovládací panel|Відкрити панель керування)$/u,
    });
  }

  /** "Start run" on the run screen after opening the control panel. */
  public startRun(): Locator {
    return this.page.getByRole("button", { name: /^(Start run|Spustit běh|Почати прогін)/u });
  }

  /** The banner under the header while the panel reconnects (SX-73). */
  public banner(): Locator {
    return this.page.getByText(
      /^(Connection lost – reconnecting…|Spojení přerušeno – obnovuji…|З’єднання втрачено – відновлення…)$/u,
    );
  }

  /** The section "Scenario" of the page, found by its heading (SX-61). */
  public scenarioHeading(): Locator {
    return this.page.getByRole("heading", { level: 2, name: /^(Scenario|Scénář|Сценарій)$/u });
  }

  /** The mode choice "Manual mode / Scenario" (SX-61). */
  public modeChoice(): Locator {
    return this.page.getByRole("radiogroup", { name: /^(Scenario|Scénář|Сценарій)$/u });
  }

  /** The option "Manual mode" of the mode choice (SX-61). */
  public manualChoice(): Locator {
    return this.page.getByRole("radio", { name: /^(Manual mode|Ruční režim|Ручний режим)$/u });
  }

  /** The option "Scenario" of the mode choice (SX-61). */
  public scenarioChoice(): Locator {
    return this.page.getByRole("radio", { name: /^(Scenario|Scénář|Сценарій)$/u });
  }

  /** The option "Manual mode" while it is checked: the default mode of a page without a scenario (SX-61). */
  public manualMode(): Locator {
    return this.page.getByRole("radio", {
      name: /^(Manual mode|Ruční režim|Ручний режим)$/u,
      checked: true,
    });
  }

  /** The search field of the inline list (SX-62). */
  public scenarioSearch(): Locator {
    return this.page.getByLabel(/^(Search scenarios|Hledat scénář|Пошук сценаріїв)$/u);
  }

  /** The toggle of the category card with this name, found by a part of its text (SX-62). */
  public categoryToggle(name: string | RegExp): Locator {
    return this.page.getByRole("heading", { level: 3, name }).getByRole("button");
  }

  /** The toggle of the locked group at the end of the list (SX-64). */
  public lockedGroup(): Locator {
    return this.page
      .getByRole("heading", {
        level: 3,
        name: /^(Not possible with the connected|Nelze s připojeným|Неможливо з підключеним)/u,
      })
      .getByRole("button");
  }

  /** One scenario row of the list, a button named by the title and "Choose" or "Chosen" (SX-62). */
  public scenarioRow(title: string): Locator {
    return this.page
      .getByRole("button", { name: title })
      .filter({ hasText: /(Choose|Vybrat|Обрати|Chosen|Zvoleno|Вибрано)$/u });
  }

  /** The first scenario row that can be chosen, in whatever language the page is (SX-62). */
  public firstScenarioRow(): Locator {
    return this.page.getByRole("button", { name: / (Choose|Vybrat|Обрати)$/u }).first();
  }

  /** The plain row of a locked scenario in the open locked group (SX-64). */
  public lockedRow(title: string): Locator {
    return this.page.getByRole("listitem").filter({ hasText: title });
  }

  /** The card "Chosen scenario" (SX-65). */
  public chosenSection(): Locator {
    return this.page.getByRole("region", {
      name: /^(Chosen scenario|Zvolený scénář|Вибраний сценарій)$/u,
    });
  }

  /** The card of the chosen scenario, by the title in it (SX-65). */
  public chosenScenario(title: string): Locator {
    return this.chosenSection().filter({ hasText: title });
  }

  /** "Change" of the card: shows the list again (SX-66). */
  public changeButton(): Locator {
    return this.page.getByRole("button", { name: /^(Change|Změnit|Змінити)$/u });
  }

  /** The toggle "Scenario preview" of the card (SX-67). */
  public previewToggle(): Locator {
    return this.page.getByRole("button", {
      name: /^(Scenario preview|Náhled scénáře|Перегляд сценарію)$/u,
    });
  }

  /** The choice "Transitions between phases" of the card (SX-65). */
  public transitions(): Locator {
    return this.page.getByRole("radiogroup", {
      name: /^(Transitions between phases|Přechody mezi fázemi|Переходи між фазами)$/u,
    });
  }

  /** Opens the page More (SX-56). */
  public async openMore(): Promise<void> {
    await this.moreLink().click();
  }

  /** Shows the inline list: chooses "Scenario" in the mode choice (SX-61). */
  public async openScenario(): Promise<void> {
    await this.scenarioChoice().click();
  }

  /** Leaves the page More with the filled control of the title row (SX-55). */
  public async leaveSubpage(): Promise<void> {
    await this.closeMore().click();
  }

  /**
   * Chooses a scenario: shows the list, finds the scenario with the search and taps its row, so the
   * card "Chosen scenario" stands in the page (SX-61..SX-65).
   */
  public async chooseScenario(title: string): Promise<void> {
    await this.openScenario();
    await this.scenarioSearch().fill(title);
    await this.scenarioRow(title).click();
    await this.chosenSection().waitFor();
  }

  /** The block "Custom scenario" at the end of the list (SI-60). */
  public importBlock(): Locator {
    return this.page.getByRole("region", {
      name: /^(Custom scenario|Vlastní scénář|Власний сценарій)$/u,
    });
  }

  /** The hidden file input of the block or of the card (SI-60, SI-63). */
  public importInput(): Locator {
    return this.page.getByTestId("scenario-import-input");
  }

  /** The button "Upload a .yaml file" of the block on a phone (SI-60). */
  public uploadButton(): Locator {
    return this.page.getByRole("button", {
      name: /^(Upload a \.yaml file|Nahrát soubor \.yaml|Завантажити файл \.yaml)$/u,
    });
  }

  /** The button "Choose a file" of the drop area from `--split` (SI-61). */
  public pickFileButton(): Locator {
    return this.page.getByRole("button", {
      name: /^(Choose a file|Vybrat soubor|Вибрати файл)$/u,
    });
  }

  /** The button "Choose another file" of the error block (SI-65). */
  public pickOtherButton(): Locator {
    return this.page.getByRole("button", {
      name: /^(Choose another file|Vybrat jiný soubor|Вибрати інший файл)$/u,
    });
  }

  /** The drop area of the block from `--split` (SI-61). */
  public dropArea(): Locator {
    return this.page.getByTestId("scenario-import-drop");
  }

  /** The row of the three text links of the block (SI-71). */
  public guideLinks(): Locator {
    return this.page.getByTestId("scenario-import-links");
  }

  /** The three text links of the block, in the order of the row (SI-71). */
  public guideLink(index: number): Locator {
    return this.guideLinks().getByRole("link").nth(index);
  }

  /** The alert of a file that cannot be used or of a refusal (SI-65, SI-66). */
  public importAlert(): Locator {
    return this.importBlock().getByRole("alert");
  }

  /** The card of an imported scenario "Chosen scenario · uploaded from a file" (SI-63). */
  public importedCard(): Locator {
    return this.page.getByRole("region", {
      name: /^(Chosen scenario · uploaded from a file|Zvolený scénář · nahraný ze souboru|Вибраний сценарій · завантажений із файлу)$/u,
    });
  }

  /** The button "Upload again" of the file row of the card (SI-63). */
  public reuploadButton(): Locator {
    return this.page.getByRole("button", {
      name: /^(Upload again|Nahrát znovu|Завантажити знову)$/u,
    });
  }

  /** The toggle of the group "Uploaded from a file" at the top of the list (SI-67). */
  public importedGroup(): Locator {
    return this.page
      .getByRole("heading", {
        level: 3,
        name: /^(Uploaded from a file|Nahraný ze souboru|Завантажені з файлу)/u,
      })
      .getByRole("button");
  }

  /** Hands a file to the hidden input, as the file dialog of the browser would (SI-62). */
  public async importFile(path: string): Promise<void> {
    await this.importInput().setInputFiles(path);
  }
}
