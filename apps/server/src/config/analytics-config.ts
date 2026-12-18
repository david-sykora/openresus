import { z } from "zod";

/** Name of the variable that holds the address of the tracker script. */
export const ANALYTICS_SCRIPT_URL = "ANALYTICS_SCRIPT_URL";

/** Name of the variable that holds the website id of the tracker. */
export const ANALYTICS_WEBSITE_ID = "ANALYTICS_WEBSITE_ID";

/** Name of the variable that holds the address of the optional session recorder script. */
export const ANALYTICS_RECORDER_URL = "ANALYTICS_RECORDER_URL";

/** The environment as this module reads it: the shape of `process.env`, like `EnvironmentVariables` of `config.ts`. */
export type AnalyticsEnvironmentVariables = Readonly<Record<string, string | undefined>>;

const HTTP_PROTOCOL = /^https?$/;

/**
 * What the host of an origin may look like when it goes into the Content Security Policy: letters,
 * digits, dots and dashes, or a bracketed IPv6 address. Anything else could end a directive, so it
 * is refused rather than escaped.
 */
const POLICY_SAFE_HOST = /^(?:[A-Za-z0-9.-]+|\[[0-9A-Fa-f:.]+\])$/;

const URL_MESSAGE = "must be an http or https URL";

const httpUrl = z.url({ protocol: HTTP_PROTOCOL, error: URL_MESSAGE });
const websiteId = z.uuid({ error: "must be a UUID" });

/** The optional tool that measures visits and, unless the visitor opts out, records the screen (ADR 0034). */
export interface AnalyticsConfig {
  /** The tool; the generic variable names allow another one later. */
  readonly provider: "umami";
  /** Address of the tracker script on the operator's instance. */
  readonly scriptUrl: string;
  /** Website id the tracker reports to. */
  readonly websiteId: string;
  /** Address of the session recorder script, on the origin of the tracker; absent without replay. */
  readonly recorderUrl?: string;
  /** Origin of the tracker: the only origin the Content Security Policy gains (AN-03). */
  readonly origin: string;
}

/** The outcome of reading the analytics variables: the configuration, or every problem found. */
export interface AnalyticsReading {
  /** The configuration; absent when analytics is off or a problem was found. */
  readonly analytics?: AnalyticsConfig;
  /** One entry per problem, formatted as `NAME: what is wrong`. */
  readonly problems: readonly string[];
}

interface ParsedVariable {
  readonly value?: string;
  readonly problem?: string;
}

function parseVariable(
  raw: string | undefined,
  name: string,
  schema: z.ZodType<string>,
): ParsedVariable {
  if (raw === undefined) {
    return {};
  }
  const parsed = schema.safeParse(raw);
  return parsed.success
    ? { value: parsed.data }
    : { problem: `${name}: ${parsed.error.issues[0]?.message ?? URL_MESSAGE}` };
}

function missingPartner(script: ParsedVariable, id: ParsedVariable): readonly string[] {
  if (script.value !== undefined && id.value === undefined && id.problem === undefined) {
    return [`${ANALYTICS_WEBSITE_ID}: is required when ${ANALYTICS_SCRIPT_URL} is set`];
  }
  if (id.value !== undefined && script.value === undefined && script.problem === undefined) {
    return [`${ANALYTICS_SCRIPT_URL}: is required when ${ANALYTICS_WEBSITE_ID} is set`];
  }
  return [];
}

function recorderProblems(
  recorder: ParsedVariable,
  script: ParsedVariable,
  id: ParsedVariable,
): readonly string[] {
  if (recorder.value === undefined) {
    return [];
  }
  if (script.problem !== undefined || id.problem !== undefined) {
    return [];
  }
  if (script.value === undefined || id.value === undefined) {
    return [
      `${ANALYTICS_RECORDER_URL}: needs ${ANALYTICS_SCRIPT_URL} and ${ANALYTICS_WEBSITE_ID} to be set`,
    ];
  }
  if (new URL(recorder.value).origin !== new URL(script.value).origin) {
    return [`${ANALYTICS_RECORDER_URL}: must be on the same origin as ${ANALYTICS_SCRIPT_URL}`];
  }
  return [];
}

function originProblems(script: ParsedVariable): readonly string[] {
  if (script.value === undefined) {
    return [];
  }
  return POLICY_SAFE_HOST.test(new URL(script.value).hostname)
    ? []
    : [`${ANALYTICS_SCRIPT_URL}: the host may only hold letters, digits, dots and dashes`];
}

/**
 * Reads the analytics variables (AN-01). Analytics is on when `ANALYTICS_SCRIPT_URL` and
 * `ANALYTICS_WEBSITE_ID` are both set, and off when neither is. `ANALYTICS_RECORDER_URL` is optional,
 * needs the other two and must be on the origin of the script. A variable that is set but empty is
 * invalid: the operator unsets it to switch analytics off.
 *
 * @param env - Environment variables, normally `process.env`.
 * @returns The configuration, or every problem found.
 */
export function readAnalytics(env: AnalyticsEnvironmentVariables): AnalyticsReading {
  const script = parseVariable(env["ANALYTICS_SCRIPT_URL"], ANALYTICS_SCRIPT_URL, httpUrl);
  const id = parseVariable(env["ANALYTICS_WEBSITE_ID"], ANALYTICS_WEBSITE_ID, websiteId);
  const recorder = parseVariable(env["ANALYTICS_RECORDER_URL"], ANALYTICS_RECORDER_URL, httpUrl);
  const problems = [
    ...[script, id, recorder].flatMap((entry) =>
      entry.problem === undefined ? [] : [entry.problem],
    ),
    ...missingPartner(script, id),
    ...recorderProblems(recorder, script, id),
    ...originProblems(script),
  ];
  if (problems.length > 0 || script.value === undefined || id.value === undefined) {
    return { problems };
  }
  return {
    problems,
    analytics: {
      provider: "umami",
      scriptUrl: script.value,
      websiteId: id.value,
      ...(recorder.value === undefined ? {} : { recorderUrl: recorder.value }),
      origin: new URL(script.value).origin,
    },
  };
}
