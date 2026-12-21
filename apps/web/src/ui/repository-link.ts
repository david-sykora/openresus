/** The links the landing page and the About dialog can show: the repository of the code and the two social pages (LL-14, LL-40, LL-45). */
export type SocialId = "github" | "instagram" | "facebook";

/** One link of the landing page. An empty `url` means the link is not set and is not shown. */
export interface SocialLink {
  readonly id: SocialId;
  /** Absolute URL, or an empty string when the address is not set. */
  readonly url: string;
}

/**
 * The links of the landing page, the one place of their addresses (LL-40, LL-45): the public
 * repository, which the "Open source · GPL-3.0" line of the landing page and the About dialog link
 * to (LL-14, LL-13), and the project's pages on Instagram and Facebook, which the bottom row of the
 * landing page links to. An empty address turns the repository line into plain text
 * and drops the link of the About dialog, or leaves a social link out, which is how the tests
 * exercise that case.
 */
export const SOCIAL_LINKS: readonly SocialLink[] = [
  { id: "github", url: "https://github.com/david-sykora/openresus" },
  { id: "instagram", url: "https://www.instagram.com/openresus.training/" },
  { id: "facebook", url: "https://www.facebook.com/profile.php?id=61586988248593" },
];

/**
 * The address of the link with the id `id`, found by its id and not by its position, or an empty
 * string when there is no such link or its address is not set (LL-45).
 *
 * @param links - The configured links.
 * @param id - The link to find.
 */
export function socialUrl(links: readonly SocialLink[], id: SocialId): string {
  return links.find((link) => link.id === id)?.url ?? "";
}

/**
 * The repository address, or an empty string when it is not set (LL-14, LL-45).
 *
 * @param links - The configured links.
 */
export function githubUrl(links: readonly SocialLink[]): string {
  return socialUrl(links, "github");
}

/** The three pages of the repository that the setup links to, as absolute addresses (SI-72). */
export interface ScenarioGuideLinks {
  /** The page that describes the scenario file. */
  readonly format: string;
  /** The section of that page with the prompt for a language model. */
  readonly prompt: string;
  /** The folder of the built-in scenario files. */
  readonly patterns: string;
}

const FORMAT_PAGE_PATH = "/blob/main/docs/scenarios/format.md";
const PROMPT_ANCHOR = "#generate-a-scenario-with-a-language-model";
const PATTERNS_PATH = "/tree/main/scenarios";

/**
 * The addresses of the scenario format page, its prompt section and the folder of the built-in
 * scenarios: the repository address plus fixed paths (SI-72). An empty repository address gives
 * none, so the setup shows no links.
 *
 * @param links - The configured links.
 * @returns The addresses, or `undefined` when the repository address is not set.
 */
export function scenarioGuideLinks(links: readonly SocialLink[]): ScenarioGuideLinks | undefined {
  const base = githubUrl(links).replace(/\/+$/u, "");
  if (base === "") {
    return undefined;
  }
  return {
    format: `${base}${FORMAT_PAGE_PATH}`,
    prompt: `${base}${FORMAT_PAGE_PATH}${PROMPT_ANCHOR}`,
    patterns: `${base}${PATTERNS_PATH}`,
  };
}
