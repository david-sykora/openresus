import { expect } from "@playwright/test";

import type { Locator, Page } from "@playwright/test";

/**
 * The device settings editor, which the frame shows over the content area (MX-94). Selectors prefer
 * role and accessible name (TE-11). Texts are matched in English and Czech.
 */
export class DeviceSettingsPage {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  /** "Edit…" of the profile card: opens the editor of the controlled device, or is disabled on the placeholder. */
  public openButton(): Locator {
    return this.page.getByRole("button", { name: /^(Edit…|Upravit…|Редагувати…)$/u });
  }

  /** Opens the editor of the selected device and waits for the form. */
  public async open(): Promise<void> {
    await this.openButton().click();
    await this.derivedCard().waitFor();
  }

  /** The heading of the frame while the editor is open: "Settings of monitor <device>" (MX-94). */
  public heading(): Locator {
    return this.page.getByRole("heading", {
      level: 2,
      name: /^(Settings of monitor|Nastavení monitoru|Налаштування монітора) /u,
    });
  }

  /** "← Back to the run" of the frame (MX-94). */
  public back(): Locator {
    return this.page.getByRole("button", {
      name: /^← (Back to the run|Zpět k běhu|Назад до прогону)$/u,
    });
  }

  /** The navigation list of the groups (full layout). */
  public groupNav(): Locator {
    return this.page.getByRole("navigation", { name: /Setting groups|Skupiny nastavení/u });
  }

  /** One group of the navigation list, matched by the start of its name (the count follows it). */
  public group(name: RegExp): Locator {
    return this.groupNav().getByRole("button", { name });
  }

  /**
   * Shows the group whose name starts with `name`: a click in the list (full layout) or the
   * choice in the select (compact layout, below `--wide`).
   */
  public async openGroup(name: string): Promise<void> {
    const select = this.page.locator("#settings-group-select");
    if ((await select.count()) > 0) {
      const texts = await select.locator("option").allTextContents();
      const label = texts.find((text) => text.startsWith(name));
      if (label === undefined) {
        throw new Error(`The select has no group that starts with "${name}"`);
      }
      await select.selectOption({ label });
      return;
    }
    await this.groupNav().getByRole("button").filter({ hasText: name }).first().click();
  }

  /** Shows a group by its descriptor id, through the list or, in the compact layout, the select. */
  public async showGroup(group: string): Promise<void> {
    const select = this.page.locator("#settings-group-select");
    if ((await select.count()) > 0) {
      await select.selectOption(group);
      return;
    }
    const labels = new Map([
      ["general", /^General\s*\d/u],
      ["manual", /^Manual\s*\d/u],
      ["simulation", /^Simulation\s*\d/u],
    ]);
    await this.group(labels.get(group) ?? /^$/u).click();
  }

  /** The profile select ("Profile:"). */
  public profileSelect(): Locator {
    return this.page.getByLabel(/^(Profile|Profil|Профіль):$/u);
  }

  /** The footer with the summary and the save buttons. */
  public footer(): Locator {
    return this.page.locator("footer").filter({ has: this.saveToProfile() });
  }

  /** The derived value card (start mode). */
  public derivedCard(): Locator {
    return this.page.getByRole("region", { name: /Start mode|Režim startu/u });
  }

  /** A shortcut of the derived value card. */
  public shortcut(name: string): Locator {
    return this.derivedCard().getByRole("radio", { name, exact: true });
  }

  /** The row of one setting, by its descriptor path. */
  public field(path: string): Locator {
    return this.page.getByTestId(`setting-${path}`);
  }

  /** The "Save to profile" button of the footer. */
  public saveToProfile(): Locator {
    return this.page.getByRole("button", {
      name: /^(Save to profile|Uložit do profilu|Зберегти в профіль)$/u,
    });
  }

  /**
   * Opens the editor, sets the language field `path` of the group `group` to Ukrainian, saves it as
   * the profile `profileName` and applies it to the device; the page names are English.
   */
  public async applyUkrainian(group: string, path: string, profileName: string): Promise<void> {
    await this.openButton().click();
    await this.profileSelect().waitFor();
    await this.openGroup(group);
    await this.field(path).getByRole("radio", { name: "Ukrainian", exact: true }).click();
    await this.saveToProfile().click();
    await this.saveAs(profileName);
    await expect(this.summary()).toHaveText(/^(No changes|Beze změn|Без змін)$/u);
    await this.saveAndApply().click();
    await this.heading().waitFor({ state: "hidden" });
  }

  /**
   * Deletes the custom profiles of the session through the REST route, as the instructor would. The
   * end-to-end server hands out the same id to every new custom profile (fixed random values), so a
   * second profile of one run needs the first one gone.
   */
  public async deleteCustomProfiles(sessionId: string, token: string): Promise<void> {
    await this.page.evaluate(
      async ({ id, bearer }): Promise<void> => {
        const base = `/api/sessions/${id}/setup-profiles`;
        const headers = { authorization: `Bearer ${bearer}` };
        const idOf = (item: unknown): string | undefined =>
          typeof item === "object" && item !== null && "id" in item ? String(item.id) : undefined;
        const profilesOf = (body: unknown): unknown[] => {
          const profiles: unknown =
            typeof body === "object" && body !== null && "profiles" in body ? body.profiles : [];
          return Array.isArray(profiles) ? (profiles as unknown[]) : [];
        };
        const customIds = (body: unknown): string[] =>
          profilesOf(body)
            .map(idOf)
            .filter((profileId): profileId is string => profileId?.startsWith("custom-") === true);
        for (const model of [
          "monitor-l15",
          "monitor-c3",
          "monitor-b8",
          "monitor-d3",
          "monitor-g1",
        ]) {
          const body: unknown = await (
            await fetch(`${base}?deviceId=${model}`, { headers })
          ).json();
          for (const profileId of customIds(body)) {
            await fetch(`${base}/${profileId}`, { method: "DELETE", headers });
          }
        }
      },
      { id: sessionId, bearer: token },
    );
  }

  /** The "Save and apply to <device>" button of the footer. */
  public saveAndApply(): Locator {
    return this.page.getByRole("button", { name: /^(Save and apply to|Uložit a použít na) /u });
  }

  /** The dialog that asks for the name of a new profile. */
  public nameDialog(): Locator {
    return this.page.getByRole("dialog", {
      name: /Save as a new profile|Uložit jako nový profil/u,
    });
  }

  /** Names a new profile in the dialog and confirms it. */
  public async saveAs(name: string): Promise<void> {
    const dialog = this.nameDialog();
    await dialog.getByLabel(/Profile name|Název profilu/u).fill(name);
    await dialog.getByRole("button", { name: /^(Save|Uložit|Зберегти)$/u }).click();
  }

  /** The footer's summary of the changes and when they apply. */
  public summary(): Locator {
    return this.page
      .locator("p")
      .getByText(
        /(No changes|Beze změn|Без змін)|(applies at the next power-on|platí při příštím zapnutí)/u,
      );
  }
}
