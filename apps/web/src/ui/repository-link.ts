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
