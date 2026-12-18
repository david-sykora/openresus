import { describe, expect, it } from "vitest";

import { MAX_SCENARIO_IMPORT_BYTES } from "@openresus/protocol";

import { sendScenarioImport } from "./import-request.js";

import type { HttpPost, HttpPostOptions } from "../../services/app-services.js";
import type { ImportFile, ImportOutcome } from "./import-request.js";

const TOKEN = "T".repeat(43);

/** An answer with a JSON body. */
interface JsonAnswer {
  readonly status: number;
  readonly body: unknown;
}

/** An answer whose body is no JSON. */
interface NotJsonAnswer {
  readonly status: number;
  readonly notJson: true;
}

/** No answer: the network is down. */
interface NetworkFailure {
  readonly network: true;
}

/** What the fake server answers. */
type Answer = JsonAnswer | NotJsonAnswer | NetworkFailure;

/** A request the fake server saw. */
interface Sent {
  readonly path: string;
  readonly options: HttpPostOptions;
}

/** What one upload came to and the requests it made. */
interface Uploaded {
  readonly outcome: ImportOutcome;
  readonly sent: Sent[];
}

/** Runs one upload against a fake server; `sent` lists the requests it saw. */
async function upload(
  answer: Answer,
  file: ImportFile = { name: "case.yaml", size: 5, text: () => Promise.resolve("a: 1\n") },
): Promise<Uploaded> {
  const sent: Sent[] = [];
  const httpPost: HttpPost = (path, options) => {
    sent.push({ path, options });
    if ("network" in answer) {
      return Promise.reject(new Error("down"));
    }
    return Promise.resolve({
      status: answer.status,
      json: () =>
        "notJson" in answer
          ? Promise.reject(new SyntaxError("no JSON"))
          : Promise.resolve(answer.body),
    });
  };
  const outcome = await sendScenarioImport({ httpPost, sessionId: "AB12CD", token: TOKEN, file });
  return { outcome, sent };
}

const IMPORTED = {
  status: "imported",
  scenarioId: "import-0a1b2c3d",
  fileName: "case.yaml",
  languages: ["cs"],
  warnings: [],
};

describe("SI-62 the request of an import", () => {
  it("SI-62 posts the file name and the text to the route of the session with the token in the header only", async () => {
    const { outcome, sent } = await upload({ status: 200, body: IMPORTED });
    expect(outcome.kind).toBe("imported");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.path).toBe("/api/sessions/AB12CD/scenario-import");
    expect(sent[0]?.options.headers).toEqual({ Authorization: `Bearer ${TOKEN}` });
    expect(sent[0]?.options.body).toEqual({ fileName: "case.yaml", source: "a: 1\n" });
    expect(JSON.stringify(sent[0]?.options.body)).not.toContain(TOKEN);
  });

  it("SI-62 TE-07 refuses 256 KiB + 1 byte without a request and sends 256 KiB exactly", async () => {
    const big: ImportFile = {
      name: "big.yaml",
      size: MAX_SCENARIO_IMPORT_BYTES + 1,
      text: () => Promise.resolve("x"),
    };
    const refused = await upload({ status: 200, body: IMPORTED }, big);
    expect(refused.outcome).toEqual({ kind: "tooLarge" });
    expect(refused.sent).toHaveLength(0);
    const limit = await upload(
      { status: 200, body: IMPORTED },
      { ...big, size: MAX_SCENARIO_IMPORT_BYTES },
    );
    expect(limit.outcome.kind).toBe("imported");
  });

  it("SI-62 cuts a file name over 255 characters, which the route would refuse", async () => {
    const { sent } = await upload(
      { status: 200, body: IMPORTED },
      { name: "n".repeat(300), size: 1, text: () => Promise.resolve("x") },
    );
    expect(JSON.stringify(sent[0]?.options.body)).toContain(`"fileName":"${"n".repeat(255)}"`);
  });

  it("SI-66 says the file is unreadable when the browser cannot read it, and sends nothing", async () => {
    const { outcome, sent } = await upload(
      { status: 200, body: IMPORTED },
      { name: "gone.yaml", size: 1, text: () => Promise.reject(new Error("gone")) },
    );
    expect(outcome).toEqual({ kind: "unreadable" });
    expect(sent).toHaveLength(0);
  });
});

describe("SI-65 SI-66 the answers", () => {
  it("SI-65 gives the problems and the count of the rest of a file that is invalid, with the file name as shown", async () => {
    const { outcome } = await upload(
      {
        status: 200,
        body: {
          status: "invalid",
          problems: [
            { code: "unknownPhase", path: "phases.0.transitions.0.to", params: { to: "x" } },
          ],
          more: 3,
        },
      },
      { name: "n".repeat(130), size: 1, text: () => Promise.resolve("x") },
    );
    expect(outcome.kind).toBe("invalid");
    if (outcome.kind === "invalid") {
      expect(outcome.problems).toHaveLength(1);
      expect(outcome.more).toBe(3);
      expect(outcome.fileName).toBe("n".repeat(120));
    }
  });

  it("SI-66 turns a refusal of the route into its error code and message", async () => {
    const { outcome } = await upload({
      status: 409,
      body: { error: "conflict", message: "wrongPhase" },
    });
    expect(outcome).toEqual({
      kind: "refused",
      refusal: { ok: false, error: "conflict", message: "wrongPhase" },
    });
  });

  it("SI-66 TS-61 does not trust an answer that is no valid body: it is a refusal, whatever its status", async () => {
    for (const answer of [
      { status: 200, body: { status: "imported" } },
      { status: 200, body: "<html>" },
      { status: 200, notJson: true as const },
      { status: 500, body: { unexpected: true } },
      { status: 502, notJson: true as const },
    ]) {
      const { outcome } = await upload(answer);
      expect(outcome).toEqual({
        kind: "refused",
        refusal: { ok: false, error: "internal" },
      });
    }
  });

  it("SI-66 says the panel is not connected when the network fails", async () => {
    const { outcome } = await upload({ network: true });
    expect(outcome).toEqual({
      kind: "refused",
      refusal: { ok: false, error: "unavailable" },
    });
  });
});
