import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { MonitorL15NibpStatusSchema } from "@openresus/protocol";
import type { NibpFailureKind } from "@openresus/protocol";

import { TranslatorContext } from "../../../i18n/translator-context.js";
import { NibpDialog } from "./NibpDialog.js";

import type { NibpDialogProps } from "./NibpDialog.js";

afterEach(() => {
  cleanup();
});

/** What the component sent: `arm` for `setNextNibpFailure`, `fail` for `failNibpNow`. */
interface Sent {
  readonly arm: (NibpFailureKind | null)[];
  readonly fail: NibpFailureKind[];
  /** How often the dialog asked to be closed. */
  closed: number;
}

/** Language of the texts, and whether the session accepts the commands (it does by default). */
interface MountOptions {
  readonly locale?: "en" | "cs";
  readonly accept?: boolean;
}

function mount(props: Partial<NibpDialogProps> = {}, options: MountOptions = {}): Sent {
  const sent: Sent = { arm: [], fail: [], closed: 0 };
  const onClose = (): void => {
    sent.closed += 1;
  };
  const accept = options.accept ?? true;
  render(() => (
    <TranslatorContext.Provider
      value={createTranslator({ locale: options.locale ?? "en", catalogues })}
    >
      <NibpDialog
        open
        available
        armed={undefined}
        nibp={undefined}
        busy={false}
        onClose={onClose}
        onArm={(kind) => {
          sent.arm.push(kind);
          return Promise.resolve(accept);
        }}
        onFailNow={(kind) => {
          sent.fail.push(kind);
          return Promise.resolve(accept);
        }}
        {...props}
      />
    </TranslatorContext.Provider>
  ));
  return sent;
}

/** A mounted group whose props the test changes afterwards. */
interface Live {
  readonly set: (next: Partial<NibpDialogProps>) => void;
}

function mountLive(initial: Partial<NibpDialogProps>, locale: "en" | "cs" = "en"): Live {
  const [props, setProps] = createSignal<Partial<NibpDialogProps>>(initial);
  render(() => (
    <TranslatorContext.Provider value={createTranslator({ locale, catalogues })}>
      <NibpDialog
        open
        available
        armed={props().armed}
        nibp={props().nibp}
        busy={false}
        onClose={() => undefined}
        onArm={() => Promise.resolve(true)}
        onFailNow={() => Promise.resolve(true)}
      />
    </TranslatorContext.Provider>
  ));
  return { set: (next) => setProps((current) => ({ ...current, ...next })) };
}

const nibp = (measuring: boolean, intervalMin: 5 | null = null): NibpDialogProps["nibp"] =>
  MonitorL15NibpStatusSchema.parse({ measuring, intervalMin });

function armSelect(): HTMLSelectElement {
  const select = screen.getByLabelText("Next measurement fails");
  if (!(select instanceof HTMLSelectElement)) {
    throw new Error("the arm control is not a select");
  }
  return select;
}

describe("NibpDialog (MX-65, NX-01)", () => {
  it("MX-65 NX-01 shows the dialog in Czech with the select on No, no Cancel and Fail now disabled", () => {
    mount({}, { locale: "cs" });

    expect(screen.getByRole("dialog", { name: "Krevní tlak (NIBP)" })).toBeTruthy();
    const select = screen.getByLabelText("Příští měření selže");
    expect(select instanceof HTMLSelectElement && select.value).toBe("none");
    expect(
      within(select)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Ne", "Slabý pulz", "Pohyb", "Časový limit", "Přetlak", "Únik vzduchu"]);
    expect(screen.queryByRole("button", { name: /Zrušit/u })).toBeNull();
    const failNow = screen.getByRole("button", { name: "Selhat teď" });
    expect(failNow.hasAttribute("disabled")).toBe(true);
  });

  it("MX-65 NX-01 choosing a kind sends setNextNibpFailure with that kind and No sends null", () => {
    const sent = mount({ armed: "motion" });

    fireEvent.change(armSelect(), { target: { value: "airLeak" } });
    fireEvent.change(armSelect(), { target: { value: "none" } });

    expect(sent.arm).toEqual(["airLeak", null]);
  });

  it("MX-65 NX-01 shows the armed kind and a quiet Cancel that clears it", () => {
    const sent = mount({ armed: "motion" });

    expect(armSelect().value).toBe("motion");
    fireEvent.click(
      screen.getByRole("button", { name: "Cancel the failure of the next measurement" }),
    );

    expect(sent.arm).toEqual([null]);
  });

  it("MX-65 NX-01 follows the conditions: the armed value goes back to No when the device consumed it", () => {
    const live = mountLive({ armed: "weakPulse" });
    expect(armSelect().value).toBe("weakPulse");
    expect(screen.getByRole("button", { name: /Cancel the failure/u })).toBeTruthy();

    live.set({ armed: undefined });

    expect(armSelect().value).toBe("none");
    expect(screen.queryByRole("button", { name: /Cancel the failure/u })).toBeNull();
  });

  it("MX-65 NX-01 shows the select on the armed value again when the session refused the change", async () => {
    mount({ armed: "motion" }, { accept: false });

    fireEvent.change(armSelect(), { target: { value: "airLeak" } });

    await vi.waitFor(() => {
      expect(armSelect().value).toBe("motion");
    });
  });

  it("MX-65 NX-01 disables the select, Cancel and Fail now while another command is in flight", () => {
    mount({ armed: "motion", busy: true, nibp: nibp(true) });

    expect(armSelect().disabled).toBe(true);
    expect(
      screen
        .getByRole("button", { name: "Cancel the failure of the next measurement" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.getByRole("button", { name: "Fail now" }).hasAttribute("disabled")).toBe(true);
  });

  it("MX-65 NX-01 enables Fail now only while the status says a measurement runs and shows Measuring…", () => {
    mount({ nibp: nibp(false) });
    expect(screen.getByRole("button", { name: "Fail now" }).hasAttribute("disabled")).toBe(true);
    expect(screen.queryByText("Measuring…")).toBeNull();
    cleanup();

    mount({ nibp: nibp(true) });
    expect(screen.getByRole("button", { name: "Fail now" }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByText("Measuring…")).toBeTruthy();
  });

  it("MX-65 NX-01 shows the interval line only when an interval is set", () => {
    mount({ nibp: nibp(false, 5) });
    expect(screen.getByText("Interval 5 min")).toBeTruthy();
    cleanup();

    mount({ nibp: nibp(false, null) });
    expect(screen.queryByText(/Interval/u)).toBeNull();
  });

  it("MX-65 NX-01 Fail now opens the dialog with Weak pulse and Fail sends failNibpNow for it", () => {
    const sent = mount({ nibp: nibp(true) }, { locale: "cs" });

    fireEvent.click(screen.getByRole("button", { name: "Selhat teď" }));
    const dialog = screen.getByRole("dialog", { name: "Selhat teď" });
    const kind = within(dialog).getByLabelText("Druh selhání");
    expect(kind instanceof HTMLSelectElement && kind.value).toBe("weakPulse");
    expect(within(dialog).queryByRole("option", { name: "Ne" })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Selhat" }));

    expect(sent.fail).toEqual(["weakPulse"]);
    expect(screen.queryByRole("dialog", { name: "Selhat teď" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Krevní tlak (NIBP)" })).toBeTruthy();
  });

  it("MX-65 NX-01 the dialog preselects the armed kind and sends the kind that was chosen in it", () => {
    const sent = mount({ armed: "overpressure", nibp: nibp(true) });

    fireEvent.click(screen.getByRole("button", { name: "Fail now" }));
    const dialog = screen.getByRole("dialog", { name: "Fail now" });
    const kind = within(dialog).getByLabelText("Kind of failure");
    expect(kind instanceof HTMLSelectElement && kind.value).toBe("overpressure");
    fireEvent.change(kind, { target: { value: "timeOut" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Fail" }));

    expect(sent.fail).toEqual(["timeOut"]);
  });

  it("MX-65 NX-01 Cancel closes the dialog without sending", () => {
    const sent = mount({ nibp: nibp(true) }, { locale: "cs" });

    fireEvent.click(screen.getByRole("button", { name: "Selhat teď" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Selhat teď" })).getByRole("button", {
        name: "Zrušit",
      }),
    );

    expect(screen.queryByRole("dialog", { name: "Selhat teď" })).toBeNull();
    expect(sent.fail).toEqual([]);
  });

  it("MX-65 NX-01 keeps the dialog open when the measurement ends, disables Fail and says No measurement is running", () => {
    const live = mountLive({ nibp: nibp(true) }, "cs");
    fireEvent.click(screen.getByRole("button", { name: "Selhat teď" }));
    const dialog = screen.getByRole("dialog", { name: "Selhat teď" });
    expect(within(dialog).queryByText("Měření neprobíhá")).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Selhat" }).hasAttribute("disabled")).toBe(
      false,
    );

    live.set({ nibp: nibp(false) });

    expect(screen.getByRole("dialog", { name: "Selhat teď" })).toBeTruthy();
    expect(within(dialog).getByText("Měření neprobíhá")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Selhat" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(within(dialog).getByRole("button", { name: "Zrušit" }).hasAttribute("disabled")).toBe(
      false,
    );
  });

  it("MX-65 has the title, the hint about 'Fail now' and 'Done', which closes the dialog", () => {
    const sent = mount({ nibp: nibp(false, 5) }, { locale: "cs" });

    const dialog = screen.getByRole("dialog", { name: "Krevní tlak (NIBP)" });
    expect(within(dialog).getByText("„Selhat teď“ jde použít jen během měření.")).toBeTruthy();
    expect(within(dialog).getByText("Interval 5 min")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Hotovo" }));

    expect(sent.closed).toBe(1);
    expect(sent.arm).toEqual([]);
    expect(sent.fail).toEqual([]);
  });

  it("MX-65 words the title, the hint and the button in English and Ukrainian", () => {
    mount({}, { locale: "en" });
    const dialog = screen.getByRole("dialog", { name: "Blood pressure (NIBP)" });
    expect(
      within(dialog).getByText("“Fail now” can be used only during a measurement."),
    ).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Done" })).toBeTruthy();
    cleanup();
    render(() => (
      <TranslatorContext.Provider value={createTranslator({ locale: "uk", catalogues })}>
        <NibpDialog
          open
          available
          armed={undefined}
          nibp={undefined}
          busy={false}
          onClose={() => undefined}
          onArm={() => Promise.resolve(true)}
          onFailNow={() => Promise.resolve(true)}
        />
      </TranslatorContext.Provider>
    ));
    expect(screen.getByRole("dialog", { name: "Артеріальний тиск (NIBP)" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Готово" })).toBeTruthy();
  });

  it("MX-65 MX-68 NX-01 hides the content and says why while no monitor is controlled or the panel is not joined", () => {
    mount({ available: false, armed: "motion", nibp: nibp(true) });

    const dialog = screen.getByRole("dialog", { name: "Blood pressure (NIBP)" });
    expect(within(dialog).getByText("Available after the device connects")).toBeTruthy();
    expect(within(dialog).queryByLabelText("Next measurement fails")).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Fail now" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Done" })).toBeNull();
  });

  it("MX-65 draws nothing while it is closed and opens with its title", () => {
    const [open, setOpen] = createSignal(false);
    render(() => (
      <TranslatorContext.Provider value={createTranslator({ locale: "en", catalogues })}>
        <NibpDialog
          open={open()}
          available
          armed={undefined}
          nibp={nibp(true)}
          busy={false}
          onClose={() => undefined}
          onArm={() => Promise.resolve(true)}
          onFailNow={() => Promise.resolve(true)}
        />
      </TranslatorContext.Provider>
    ));
    expect(screen.queryByRole("dialog")).toBeNull();
    setOpen(true);
    expect(screen.getByRole("dialog", { name: "Blood pressure (NIBP)" })).toBeTruthy();
  });
});
