import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";

import {
  highlightedEntry,
  openSoftkeyMenu,
  rotateHighlight,
  stepUp,
} from "../menus/softkey-menu.js";
import { gainOfVolume } from "../sound/gain.js";
import { TONES } from "../sound/tone-table.js";
import {
  QRS_MENU_ID,
  QRS_SOFTKEY_MENU,
  QRS_TONE_HZ,
  QRS_VOLUMES,
  dynamicPitchOf,
  speakerLevelOf,
  volumeOfEntry,
} from "./qrs-tone.js";

describe("the QRS softkey menu", () => {
  it("C3-ECG-024 stands above slot 1 in monitoring mode with the rows 10, 8, 6, 4, Off from top to bottom and Off highlighted", () => {
    expect(QRS_SOFTKEY_MENU.slot).toBe(1);
    expect(QRS_SOFTKEY_MENU.modes).toEqual(["monitoring"]);
    expect(QRS_SOFTKEY_MENU.entries.map((entry) => entry.id)).toEqual(["10", "8", "6", "4", "off"]);
    const menu = openSoftkeyMenu(QRS_SOFTKEY_MENU);
    expect(highlightedEntry(menu)?.id).toBe("off");
    expect(QRS_MENU_ID).toBe("qrs");
  });

  it("C3-ECG-024 applies every highlighted row at once, clockwise is a larger volume and the jog dial does not wrap", () => {
    expect(QRS_SOFTKEY_MENU.appliesAtOnce).toBe(true);
    expect(QRS_SOFTKEY_MENU.clockwiseMoves).toBe("up");
    expect(QRS_SOFTKEY_MENU.wraps).toBe(false);
    let menu = openSoftkeyMenu(QRS_SOFTKEY_MENU);
    const ids: string[] = [];
    for (let step = 0; step < 6; step += 1) {
      menu = rotateHighlight(menu, 1);
      ids.push(highlightedEntry(menu)?.id ?? "");
    }
    expect(ids).toEqual(["4", "6", "8", "10", "10", "10"]);
    expect(highlightedEntry(rotateHighlight(openSoftkeyMenu(QRS_SOFTKEY_MENU), -1))?.id).toBe(
      "off",
    );
  });

  it("C3-ECG-024 OQ-589 wraps from 10 to Off when softkey 1 is pressed again", () => {
    let menu = openSoftkeyMenu(QRS_SOFTKEY_MENU);
    const ids: string[] = [];
    for (let press = 0; press < 6; press += 1) {
      menu = stepUp(menu);
      ids.push(highlightedEntry(menu)?.id ?? "");
    }
    expect(ids).toEqual(["4", "6", "8", "10", "off", "4"]);
  });

  it("C3-ECG-025 opens only while the setup field qrsPulseTone.enabled is on", () => {
    expect(QRS_SOFTKEY_MENU.enabledBy?.(monitorC3FactoryProfile)).toBe(true);
    const off = {
      ...monitorC3FactoryProfile,
      qrsPulseTone: { ...monitorC3FactoryProfile.qrsPulseTone, enabled: false },
    };
    expect(QRS_SOFTKEY_MENU.enabledBy?.(off)).toBe(false);
  });

  it("C3-SND-007 maps the entries of the menu to the volumes Off, 4, 6, 8 and 10 and nothing else", () => {
    expect(QRS_VOLUMES).toEqual(["off", 4, 6, 8, 10]);
    expect(["off", "4", "6", "8", "10"].map(volumeOfEntry)).toEqual(["off", 4, 6, 8, 10]);
    expect(volumeOfEntry("7")).toBeUndefined();
  });

  it("C3-SND-007 plays the volume steps at 40, 60, 80 and 100 % of the device maximum (OQ-588)", () => {
    expect(QRS_VOLUMES.map(gainOfVolume)).toEqual([0, 0.4, 0.6, 0.8, 1]);
  });
});

describe("the speaker symbol and the tone", () => {
  it("C3-ECG-023 shows the crossed speaker for Off, the plain speaker for 4, one wave for 6, two for 8 and three for 10", () => {
    expect(QRS_VOLUMES.map(speakerLevelOf)).toEqual([
      "crossed",
      "plain",
      "oneWave",
      "twoWaves",
      "threeWaves",
    ]);
  });

  it("C3-SND-006 sounds tone-qrs at about 431 Hz for about 0.16 s (C3-ECG-022)", () => {
    const [segment] = TONES["tone-qrs"].segments;
    expect(QRS_TONE_HZ).toBe(431);
    expect(segment).toEqual({ type: "tone", startHz: 431, endHz: 431, durationMs: 160 });
  });

  it("C3-ECG-022 OQ-588 OQ-753 raises the pitch of the Dynamic tone from 400 Hz at 50 % to 1000 Hz at 100 % SpO2", () => {
    expect(dynamicPitchOf(50)).toBe(400);
    expect(dynamicPitchOf(75)).toBe(700);
    expect(dynamicPitchOf(100)).toBe(1000);
    expect(dynamicPitchOf(30)).toBe(400);
    expect(dynamicPitchOf(100.5)).toBe(1000);
  });
});
