import { fetchPublishedProperties } from "./properties";
import type { Property } from "./mock-data";

/**
 * Listings for the first page load, so search engines and slow phones get them in the page itself.
 * In the browser it returns null straight away, so moving between pages never waits.
 * Null means "not known": never treat it as "no listings".
 */
export async function listingsForServer(): Promise<Property[] | null> {
  if (typeof window !== "undefined") return null;
  const tooSlow = new Promise<null>((done) => setTimeout(() => done(null), 2500));
  return Promise.race([fetchPublishedProperties().catch(() => null), tooSlow]);
}

/** Keeps pages with nothing to show out of search results until a property is added there. */
export const hideWhenEmpty = (count: number | null | undefined) =>
  count === 0 ? [{ name: "robots", content: "noindex, follow" }] : [];
