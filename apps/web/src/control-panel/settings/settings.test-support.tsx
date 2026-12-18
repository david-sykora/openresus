import { fireEvent, render, screen, within } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { expect, vi } from "vitest";

import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import { catalogues, createTranslator } from "@openresus/i18n";
import { SessionDeviceSchema, SessionStateSchema } from "@openresus/protocol";
import type { DeviceId, InstructorCommand, SessionDevice, SessionState } from "@openresus/protocol";

import { createTestServices } from "../../device-host/services.test-support.js";
import { deviceRegistry } from "../../devices/registry.js";
import { TranslatorContext } from "../../i18n/translator-context.js";
import { ServicesContext } from "../../services/services-context.js";
import { TEST_DEVICE_INSTANCE_ID, sessionStateWire } from "../../session/fixtures.test-support.js";
import { modelNamer } from "../preparation/default-monitor-model.js";
import { AreaFrame } from "../shell/AreaFrame.js";
import { deviceTitle } from "../shell/device-title.js";
import { NavigationGuardContext, createNavigationGuard } from "../shell/navigation-guard.js";
import { NO_DRAFT_MEMORY, DraftMemoryContext } from "./draft-memory.js";
import { DEVICE_ID, createFakeProfileService } from "./fake-profile-service.test-support.js";
import { SettingsEditor } from "./SettingsEditor.js";

import type { CommandOutcome } from "../client/instructor-session-client.js";
import type { NavigationGuard } from "../shell/navigation-guard.js";
import type { ViewDensity } from "../shell/view-density.js";
import type { DraftMemory } from "./draft-memory.js";
import type { FakeProfileService } from "./fake-profile-service.test-support.js";
import type { ProfileApi } from "./profile-api.js";
import type { SettingsClient } from "./use-settings-editor.js";

/** The device instance the tests edit. */
export function testDevice(
  setupProfileId: string | null = null,
  deviceId: DeviceId = DEVICE_ID,
): SessionDevice {
  return SessionDeviceSchema.parse({
    deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
    deviceId,
    connected: true,
    label: null,
    setupProfileId,
  });
}

/** A session state with the given session defaults. */
export function testSessionState(defaults: Readonly<Record<string, string>> = {}): SessionState {
  return SessionStateSchema.parse(sessionStateWire({ defaultSetupProfiles: defaults }));
}

/** Options of {@link renderEditor}. */
export interface RenderEditorOptions {
  readonly service?: FakeProfileService;
  /** Replaces the service api, for example to make a request fail. */
  readonly api?: ProfileApi;
  readonly device?: SessionDevice;
  readonly defaults?: Readonly<Record<string, string>>;
  readonly density?: ViewDensity;
  readonly locale?: "en" | "cs";
  readonly enabled?: boolean;
  /** Device definitions the app offers; the registry by default. */
  readonly devices?: readonly AnyDeviceDefinition[];
  /** The navigation guard of the run screen the editor is in; the editor registers with it, and "Back to the run" of the frame asks it. */
  readonly guard?: NavigationGuard;
  /** Keeps the unsaved draft of the run screen the editor is in. */
  readonly memory?: DraftMemory;
  /** Result of `setDeviceSetupProfile`. */
  readonly outcome?: CommandOutcome;
}

/** The editor that {@link renderEditor} mounted, with the handles tests use. */
export interface RenderedEditor {
  readonly service: FakeProfileService;
  readonly commands: InstructorCommand[];
  readonly onClose: ReturnType<typeof vi.fn<() => void>>;
  readonly onProfilesChanged: ReturnType<typeof vi.fn<() => void>>;
}

/**
 * Mounts the settings editor on a fake service and a fake client.
 *
 * @param options - Service, device, density and language.
 * @returns The handles.
 */
export function renderEditor(options: RenderEditorOptions = {}): RenderedEditor {
  const service = options.service ?? createFakeProfileService();
  const commands: InstructorCommand[] = [];
  const state = testSessionState(options.defaults);
  const client: SettingsClient = {
    send: (command) => {
      commands.push(command);
      return Promise.resolve(options.outcome ?? { ok: true });
    },
    sessionState: () => state,
  };
  const onClose = vi.fn<() => void>();
  const onProfilesChanged = vi.fn<() => void>();
  const translator = createTranslator({ locale: options.locale ?? "en", catalogues });
  const services = createTestServices({ devices: options.devices ?? deviceRegistry }).services;
  const [profiles, setProfiles] = createSignal(service.list());
  const guard = options.guard ?? createNavigationGuard();
  const device = options.device ?? testDevice();
  const modelNameOf = modelNamer(translator, options.devices ?? deviceRegistry);
  render(() => (
    <TranslatorContext.Provider value={translator}>
      <ServicesContext.Provider value={services}>
        <NavigationGuardContext.Provider value={guard}>
          <DraftMemoryContext.Provider value={options.memory ?? NO_DRAFT_MEMORY}>
            <AreaFrame
              title={translator.t("controlPanel.frame.settingsTitle", {
                device: deviceTitle(device, modelNameOf),
              })}
              enabled={options.enabled ?? true}
              onBack={() => {
                guard.request(() => {
                  onClose();
                });
              }}
            >
              <SettingsEditor
                client={client}
                device={device}
                api={options.api ?? service.api}
                profiles={profiles()}
                modelNameOf={modelNameOf}
                density={options.density ?? "full"}
                enabled={options.enabled ?? true}
                onProfilesChanged={() => {
                  setProfiles(service.list());
                  onProfilesChanged();
                  return Promise.resolve();
                }}
                onClose={() => {
                  onClose();
                }}
              />
            </AreaFrame>
          </DraftMemoryContext.Provider>
        </NavigationGuardContext.Provider>
      </ServicesContext.Provider>
    </TranslatorContext.Provider>
  ));
  return { service, commands, onClose, onProfilesChanged };
}

/** Waits until the profile is loaded and the derived value card is on screen. */
export async function editorReady(): Promise<void> {
  await screen.findByRole("heading", { level: 3, name: /Start mode|Režim startu/u });
}

/** The group list (a navigation list) of the full layout. */
export function groupNav(): HTMLElement {
  return screen.getByRole("navigation", { name: /Setting groups|Skupiny nastavení/u });
}

/** Clicks a group in the group list. */
export function selectGroup(name: RegExp): void {
  fireEvent.click(within(groupNav()).getByRole("button", { name }));
}

/** Expects the footer to count this many changed settings (ST-08). */
export function expectChangeCount(count: number): void {
  const footer = within(screen.getByRole("contentinfo"));
  if (count === 0) {
    expect(footer.getByText("No changes")).toBeTruthy();
    return;
  }
  expect(footer.getByText((text) => text.startsWith(`${count.toString()} change`))).toBeTruthy();
}

/** Types into the search field. */
export function search(text: string): void {
  fireEvent.input(screen.getByRole("searchbox"), { target: { value: text } });
}

/** The profile select of the toolbar. */
export function profileSelect(): HTMLSelectElement {
  const select = screen.getByLabelText(/^(Profile|Profil):$/u);
  if (!(select instanceof HTMLSelectElement)) {
    throw new Error("The profile select is not a select");
  }
  return select;
}

/** The visible label of the option the profile select shows. */
export function selectedProfileLabel(): string {
  return profileSelect().selectedOptions[0]?.textContent ?? "";
}

/** Chooses an item of the profile menu. */
export function chooseProfileAction(name: RegExp): void {
  fireEvent.click(screen.getByRole("button", { name: /Profile actions|Správa profilů/u }));
  fireEvent.click(screen.getByRole("menuitem", { name }));
}

export {
  FakeProfileService,
  createFakeProfileService,
} from "./fake-profile-service.test-support.js";
export type {
  ForcedFailure,
  SeedProfile,
  ServiceCall,
} from "./fake-profile-service.test-support.js";
