import { MemoryRouter } from "@solidjs/router";
import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { InstructorToken } from "@openresus/protocol";

import { MenuConfirm } from "../device-host/MenuConfirm.js";
import { createTestServices } from "../device-host/services.test-support.js";
import { TrainingLine } from "../device-host/TrainingLine.js";
import { FullCatalogues } from "../i18n/catalogues.test-support.js";
import { JoinSessionSection } from "../landing/JoinSessionSection.js";
import { ServicesContext } from "../services/services-context.js";
import { QrCode } from "../ui/QrCode.js";
import { ControlLinkSection } from "./preparation/ControlLinkSection.js";
import { LinkRow } from "./preparation/LinkRow.js";
import { ParticipantLink } from "./preparation/ParticipantLink.js";
import { QrFigure } from "./preparation/QrFigure.js";
import { FieldControl } from "./settings/fields/FieldControl.js";
import { FormToolbar } from "./settings/FormToolbar.js";
import { ProfileDialogs } from "./settings/ProfileDialogs.js";
import { ShareDialog } from "./shell/ShareDialog.js";

import type { FieldControlInput } from "./settings/fields/field-control-input.js";
import type { JSX } from "solid-js";

const SESSION_ID = "123e4567-e89b-42d3-a456-426614174000";
const TOKEN = "A".repeat(43) as InstructorToken;
const CODE = "K7M2QX";

afterEach(() => {
  cleanup();
});

/** Renders `ui` with a translator and test services around it. */
function renderWithCatalogues(ui: () => JSX.Element): void {
  const { services } = createTestServices();
  render(() => (
    <FullCatalogues>
      <ServicesContext.Provider value={services}>{ui()}</ServicesContext.Provider>
    </FullCatalogues>
  ));
}

/** The elements of the page that carry one of the two recording attributes. */
function marked(attribute: "data-analytics-block" | "data-analytics-mask"): readonly Element[] {
  return [...document.querySelectorAll(`[${attribute}]`)];
}

describe("AN-09 elements that a recording blocks", () => {
  it("AN-09 blocks every QR code and the figure around the QR code of the training", () => {
    renderWithCatalogues(() => <QrCode text="https://x.example/d/K7M2QX" label="QR" />);
    expect(marked("data-analytics-block")).toHaveLength(1);
    expect(
      screen.getByRole("img", { name: "QR" }).closest("[data-analytics-block]"),
    ).not.toBeNull();
    cleanup();
    renderWithCatalogues(() => <QrFigure link="https://x.example/d/K7M2QX" size="medium" />);
    expect(marked("data-analytics-block").length).toBeGreaterThanOrEqual(2);
  });

  it("AN-09 blocks the instructor link field together with its copy button", () => {
    renderWithCatalogues(() => <LinkRow link="https://x.example/control/x#t=y" label="Link" />);
    const row = marked("data-analytics-block").at(0);
    expect(row).toBeDefined();
    expect(row?.querySelector("input")).not.toBeNull();
    expect(row?.querySelector("button")).not.toBeNull();
  });

  it("AN-09 blocks the whole instructor link section: the QR code, the field and the button", () => {
    renderWithCatalogues(() => <ControlLinkSection sessionId={SESSION_ID} token={TOKEN} />);
    const blocked = marked("data-analytics-block");
    expect(blocked.length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("textbox").closest("[data-analytics-block]")).not.toBeNull();
    expect(screen.getByRole("img").closest("[data-analytics-block]")).not.toBeNull();
    expect(
      screen.getByRole("button", { name: /copy|kop/iu }).closest("[data-analytics-block]"),
    ).not.toBeNull();
  });
});

describe("AN-09 elements that a recording masks", () => {
  it("AN-09 masks the participants' link, which holds the session code", () => {
    renderWithCatalogues(() => <ParticipantLink link={`https://x.example/d/${CODE}`} />);
    expect(screen.getByRole("link").closest("[data-analytics-mask]")).not.toBeNull();
  });

  it("AN-09 masks the training line of the picker and of the device menu", () => {
    renderWithCatalogues(() => <TrainingLine deviceName="Monitor" code={CODE} />);
    expect(screen.getByText(CODE).hasAttribute("data-analytics-mask")).toBe(true);
    cleanup();
    renderWithCatalogues(() => (
      <MenuConfirm
        heading="Leave?"
        code={CODE}
        confirmLabel="Leave"
        onBack={vi.fn()}
        onConfirm={vi.fn()}
      />
    ));
    expect(screen.getByText(CODE).hasAttribute("data-analytics-mask")).toBe(true);
  });

  it("AN-09 masks the code in the dialog that shares the training", () => {
    renderWithCatalogues(() => <ShareDialog open={true} code={CODE} onClose={vi.fn()} />);
    expect(screen.getByText(CODE).hasAttribute("data-analytics-mask")).toBe(true);
  });

  it("AN-09 masks the name field of the profile dialogs", () => {
    renderWithCatalogues(() => (
      <ProfileDialogs
        dialog={{ kind: "saveAs", thenApply: false }}
        initialName="My profile"
        profileName="My profile"
        changesText=""
        nameError={undefined}
        busy={false}
        onClose={vi.fn()}
        onConfirmName={vi.fn()}
        onConfirmDelete={vi.fn()}
        onConfirmDiscard={vi.fn()}
      />
    ));
    expect(screen.getByRole("textbox").hasAttribute("data-analytics-mask")).toBe(true);
  });
});

/** Renders one control of the settings forms with a value, as the device settings do. */
function renderField(kind: string, value: FieldControlInput["value"]): void {
  renderWithCatalogues(() => (
    <FieldControl
      kind={kind}
      id="field"
      label="Field label"
      describedBy={undefined}
      disabled={false}
      invalid={false}
      value={value}
      choices={[]}
      itemChoices={[]}
      bounds={{ min: 0, max: 10, step: 1 }}
      acceptsOff={false}
      listBounds={{ minItems: 0, maxItems: 5 }}
      nullable={false}
      itemLabel={(position) => `Item ${String(position + 1)}`}
      onChange={vi.fn()}
    />
  ));
}

describe("AR-05 free text of the device settings forms", () => {
  it("AR-05 masks the text field of a settings form", () => {
    renderField("text", "Ward 7");
    const field = screen.getByRole("textbox", { name: "Field label" });
    expect(field.hasAttribute("data-analytics-mask")).toBe(true);
    expect(field.hasAttribute("data-analytics-block")).toBe(false);
  });

  it("AR-05 masks every text of a site list: its entries and the entry that adds one", () => {
    renderField("siteList", ["Ward 7", "Theatre 2"]);
    const fields = screen.getAllByRole("textbox");
    expect(fields).toHaveLength(3);
    for (const field of fields) {
      expect(field.hasAttribute("data-analytics-mask")).toBe(true);
    }
  });

  it("AR-05 blocks the PIN field of a settings form, not only masks it", () => {
    renderField("pin", "1234");
    const field = document.querySelector("input[type='password']");
    expect(field?.hasAttribute("data-analytics-block")).toBe(true);
  });

  it("AR-05 leaves no free-text input of the settings forms without a mask or a block", () => {
    const cases: readonly (readonly [string, FieldControlInput["value"]])[] = [
      ["text", "x"],
      ["siteList", ["x"]],
      ["pin", "1"],
    ];
    for (const [kind, value] of cases) {
      renderField(kind, value);
      for (const input of document.querySelectorAll("input")) {
        expect(
          input.hasAttribute("data-analytics-mask") || input.hasAttribute("data-analytics-block"),
        ).toBe(true);
      }
      cleanup();
    }
  });
});

describe("AR-05 other free text a visitor types", () => {
  it("AR-05 masks the session code field of the landing page", () => {
    renderWithCatalogues(() => <MemoryRouter root={() => <JoinSessionSection />} />);
    expect(screen.getByRole("textbox").hasAttribute("data-analytics-mask")).toBe(true);
  });

  it("AR-05 masks the search field of the settings forms", () => {
    renderWithCatalogues(() => (
      <FormToolbar
        profiles={[]}
        profileId=""
        managed={false}
        canCreate={false}
        query=""
        disabled={false}
        onProfile={vi.fn()}
        onQuery={vi.fn()}
        onNew={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />
    ));
    expect(screen.getByRole("searchbox").hasAttribute("data-analytics-mask")).toBe(true);
  });
});
