import { ControlPanelPage } from "./control-panel.page.js";

import type { Locator, Page } from "@playwright/test";

/**
 * The panel "Monitor" of the control panel run screen. Selectors prefer role and accessible name
 * (TE-11).
 */
export class DeviceTabPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /**
   * Opens the panel "Monitor" with the chip of the run header (MX-72) and waits for the list.
   */
  public async openPanel(): Promise<void> {
    await new ControlPanelPage(this.page).monitorChip().click();
    await this.panel().waitFor({ state: "visible" });
    await this.list().waitFor({ state: "visible" });
  }

  /** The panel "Monitor" (MX-74): a dialog in the `panel` presentation. */
  public panel(): Locator {
    return this.page.getByRole("dialog", { name: /^(Monitor|Монітор)$/u });
  }

  /** The list of the monitors of the session (PV-03). */
  public list(): Locator {
    return this.page.getByRole("region", {
      name: /^(Monitors in this training|Monitory v tréninku|Монітори в тренуванні)$/u,
    });
  }

  /** The card of one device in the list, by the start of its name; a slot that waits is not a row (PV-04, PV-07). */
  public row(name: string | RegExp): Locator {
    return this.list()
      .getByRole("group", { name })
      .and(this.page.locator('[role="group"]:not([data-empty])'));
  }

  /** The card of the controlled device, with the accent edge (PV-04, PV-05). */
  public controlledRow(): Locator {
    return this.list().locator('[role="group"][data-selected="true"]');
  }

  /** The dashed card of a monitor that has not connected yet (PV-07). */
  public pendingSlot(model: "MonitorL15" | "MonitorC3" | "MonitorB8"): Locator {
    const names = new Map([
      ["MonitorL15", /^MonitorL15 · (waiting to connect|čeká na připojení)$/u],
      ["MonitorC3", /^MonitorC3 · (waiting to connect|čeká na připojení)$/u],
      ["MonitorB8", /^MonitorB8 · (waiting to connect|čeká na připojení)$/u],
    ]);
    return this.list().getByRole("group", { name: names.get(model) ?? /^$/u });
  }

  /** "+ Add a monitor" of the head row (PV-03). */
  public addMonitor(): Locator {
    return this.page.getByRole("button", {
      name: /^(\+ Add a monitor|\+ Přidat monitor|\+ Додати монітор)$/u,
    });
  }

  /** The add-monitor sheet (PV-06). */
  public sheet(): Locator {
    return this.page.getByRole("dialog", {
      name: /^(Add a monitor|Přidat monitor|Додати монітор)$/u,
    });
  }

  /** The card of one monitor model in the add-monitor sheet (PV-06). */
  public modelCard(
    model: "MonitorL15" | "MonitorC3" | "MonitorB8" | "MonitorD3" | "MonitorG1",
  ): Locator {
    return this.sheet().getByRole("radio", { name: model });
  }

  /** "Open here (new window)" of the sheet: the link that opens the monitor screen (PV-06). */
  public openHere(): Locator {
    return this.sheet().getByRole("link", {
      name: /^(Open here \(new window\)|Otevřít zde \(nové okno\))$/u,
    });
  }

  /** The profile card, last in the view (PV-09). */
  public profileCard(): Locator {
    return this.page.getByRole("region", {
      name: /^(Setup profile|Profil nastavení|Профіль налаштувань)$/u,
    });
  }

  /** "Edit…" of the profile card: opens the settings editor of the controlled device (PV-09). */
  public editProfile(): Locator {
    return this.profileCard().getByRole("button", { name: /^(Edit…|Upravit…|Редагувати…)$/u });
  }

  /** Setup-profile select on the panel "Monitor". */
  public setupProfile(): Locator {
    return this.profileCard().getByRole("combobox", {
      name: /^(Setup profile|Profil nastavení|Профіль налаштувань)$/u,
    });
  }

  /** The battery select of the slot with this label (CC-05); MonitorC3 has three, named after their module. */
  public slotBattery(label: string | RegExp): Locator {
    return this.page.getByLabel(label);
  }

  /** Battery 1 select. */
  public battery1(): Locator {
    return this.page.getByLabel(/Battery 1|Baterie 1/u);
  }

  /** Mains switch. */
  public mains(): Locator {
    return this.page.getByRole("switch", { name: /Mains|Síť/u });
  }
}
