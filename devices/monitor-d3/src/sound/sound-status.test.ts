import { describe, expect, it } from "vitest";

import { SOUND_IDS, SOUND_STATUS, isSoundAudible, statusOfSound } from "./sound-status.js";
import { TONE_IDS } from "./tone-table.js";
import { VOICE_IDS, VOICE_TABLE, voiceSpecOf } from "./voice-table.js";

const MANIFEST = import.meta.glob<string>("../../../../docs/sounds.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** One row of a table of the manifest. */
interface ManifestRow {
  readonly id: string;
  readonly kind: string;
  readonly status: string;
}

/** The text of one `## <heading>` section of `docs/sounds.md` up to the next `## ` heading. */
function sectionOf(heading: string): string {
  const text = Object.values(MANIFEST).join("");
  const start = text.indexOf(`\n## ${heading}\n`);
  expect(start, `section ${heading}`).toBeGreaterThanOrEqual(0);
  const next = text.indexOf("\n## ", start + 1);
  return text.slice(start, next < 0 ? undefined : next);
}

/** The rows of the tables under the sub-heading `### <sub>` of a section; the status is in cell `statusCell`. */
function rowsUnder(section: string, sub: string, statusCell: number): readonly ManifestRow[] {
  const start = section.indexOf(`### ${sub}`);
  expect(start, `sub-section ${sub}`).toBeGreaterThanOrEqual(0);
  const next = section.indexOf("\n### ", start + 1);
  const body = section.slice(start, next < 0 ? undefined : next);
  return body.split("\n").flatMap((line) => {
    const cells = line.split("|").map((cell) => cell.trim());
    const id = /^`([a-z0-9-]+)`$/u.exec(cells[1] ?? "")?.[1];
    const status = /^`([a-z]+)`$/u.exec(cells.at(statusCell) ?? "")?.[1];
    return id === undefined || status === undefined ? [] : [{ id, kind: cells[2] ?? "", status }];
  });
}

describe("FD-01 manifest of MonitorD3", () => {
  it("D3-SND-003 FD-01 lists the 12 tones and 11 voices of the code in docs/sounds.md with the status of the typed table", () => {
    const rows = rowsUnder(sectionOf("MonitorD3"), "Sounds in the code", 5);
    expect(rows).toHaveLength(23);
    expect(rows).toHaveLength(Object.keys(SOUND_STATUS).length);
    expect(Object.fromEntries(rows.map((row) => [row.id, row.status]))).toEqual(SOUND_STATUS);
    expect(rows.map((row) => row.id)).toEqual([...SOUND_IDS]);
    expect(rows.filter((row) => row.kind === "tone")).toHaveLength(12);
    expect(rows.filter((row) => row.kind === "voice")).toHaveLength(11);
    for (const row of rows) {
      expect(row.kind, row.id).toBe(row.id.startsWith("tone-") ? "tone" : "voice");
    }
  });

  it("D3-SND-003 FD-01 lists in Recordings to deliver exactly the sounds that are not verified: 3 tones and 11 voices", () => {
    const delivered = rowsUnder(sectionOf("Recordings to deliver"), "MonitorD3", 2).map(
      (row) => row.id,
    );
    const muted = SOUND_IDS.filter((id) => statusOfSound(id) !== "verified");
    expect([...delivered].sort()).toEqual([...muted].sort());
    expect(muted).toHaveLength(14);
  });

  it("D3-SND-002 holds the statuses of 12: nine tones verified, three tones and every voice prompt unsure", () => {
    const verified = TONE_IDS.filter((id) => statusOfSound(id) === "verified");
    expect(verified).toHaveLength(9);
    for (const id of ["tone-alarm-reminder", "tone-pulse", "tone-nibp-done"] as const) {
      expect(statusOfSound(id), id).toBe("unsure");
    }
    for (const id of VOICE_IDS) {
      expect(statusOfSound(id), id).toBe("unsure");
    }
  });

  it("D3-SND-002 only a verified sound is audible", () => {
    expect(isSoundAudible("tone-key")).toBe(true);
    expect(isSoundAudible("tone-pulse")).toBe(false);
    expect(isSoundAudible("voice-apply-pads")).toBe(false);
    expect(isSoundAudible("tone-pulse", () => "verified")).toBe(true);
    expect(isSoundAudible("tone-key", () => "placeholder")).toBe(false);
  });

  it("D3-SND-003 the introduction of the manifest names the typed table of MonitorD3", () => {
    expect(Object.values(MANIFEST).join("")).toContain(
      "devices/monitor-d3/src/sound/sound-status.ts",
    );
  });

  it("D3-SND-025 the eleven voice ids exist with their wording, trigger owner and nominal length, each unsure", () => {
    expect(VOICE_IDS).toHaveLength(11);
    expect(Object.keys(VOICE_TABLE)).toEqual([...VOICE_IDS]);
    expect(voiceSpecOf("voice-analyzing")).toEqual({
      id: "voice-analyzing",
      wording: "Analyzing now. Do not touch patient.",
      owner: "06",
      lengthMs: 2700,
    });
    expect(voiceSpecOf("voice-ventilate").owner).toBe("07");
    expect(VOICE_IDS.filter((id) => voiceSpecOf(id).owner === "06")).toHaveLength(10);
    for (const id of VOICE_IDS) {
      expect(voiceSpecOf(id).wording.length, id).toBeGreaterThan(0);
    }
  });

  it("D3-SND-027 the nominal lengths are the slot lengths: 1.3, 1.0, 2.7, 1.7, 2.6, 0.9, 1.2, 2.5, 3.4, 2.6 and 1.5 s", () => {
    expect(VOICE_IDS.map((id) => voiceSpecOf(id).lengthMs)).toEqual([
      1300, 1000, 2700, 1700, 2600, 900, 1200, 2500, 3400, 2600, 1500,
    ]);
  });
});
