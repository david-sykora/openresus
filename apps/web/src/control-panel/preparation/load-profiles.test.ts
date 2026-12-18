import { describe, expect, it } from "vitest";

import { TEST_SESSION_ID, createRecordingLogger } from "../../session/fixtures.test-support.js";
import { loadSetupProfiles } from "./load-profiles.js";

import type { HttpGet } from "../../services/app-services.js";

const TOKEN = "A".repeat(43);

describe("loadSetupProfiles", () => {
  it("returns undefined when the list is refused or the network fails", async () => {
    const logger = createRecordingLogger();
    const refused = await loadSetupProfiles(
      () => Promise.resolve({ status: 404, json: () => Promise.resolve({ error: "notFound" }) }),
      TEST_SESSION_ID,
      "monitor-l15",
      TOKEN,
      logger,
    );
    expect(refused).toBeUndefined();
    const down = await loadSetupProfiles(
      () => Promise.reject(new Error("down")),
      TEST_SESSION_ID,
      "monitor-l15",
      TOKEN,
      logger,
    );
    expect(down).toBeUndefined();
    expect(JSON.stringify(logger.entries)).not.toContain(TOKEN);
  });

  it("returns the profiles of a valid list", async () => {
    const httpGet: HttpGet = (path, options) => {
      expect(path).toContain("/setup-profiles?deviceId=monitor-l15");
      expect(options?.headers["Authorization"]).toBe(`Bearer ${TOKEN}`);
      return Promise.resolve({
        status: 200,
        json: () =>
          Promise.resolve({
            profiles: [
              {
                id: "factory",
                deviceId: "monitor-l15",
                builtin: true,
                nameKey: "controlPanel.setupProfiles.builtin.factory",
              },
            ],
          }),
      });
    };
    const profiles = await loadSetupProfiles(
      httpGet,
      TEST_SESSION_ID,
      "monitor-l15",
      TOKEN,
      createRecordingLogger(),
    );
    expect(profiles?.map((profile) => profile.id)).toEqual(["factory"]);
  });
});
