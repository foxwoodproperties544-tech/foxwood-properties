/** "kabarak, Kabarak, Nakuru" becomes "Kabarak, Nakuru": the same place is written once. */
export function placeName(...parts: (string | null | undefined)[]): string {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const list = parts.map((p) => p?.trim() ?? "").filter(Boolean);
  return list.filter((p, i) => !list.slice(i + 1).some((q) => same(p, q))).join(", ");
}

const BEDROOM_TYPES = new Set(["Houses", "Apartments", "Villas", "Townhouses", "Maisonettes", "Bungalows", "Flats", "Duplexes", "Penthouses"]);
/** Homes must say how many bedrooms they have, or bedroom searches never find them. */
export const needsBedrooms = (type: string, bedrooms: string | number) => BEDROOM_TYPES.has(type) && !(Number(bedrooms) > 0);
/** Reads "3-BR", "5 bedroom" or "2br" from a title. */
export function bedroomsInTitle(title: string): number | null {
  const n = Number(/\b(\d{1,2})[\s-]*(?:br|bed|beds|bedroom|bedrooms|bdr)\b/i.exec(title)?.[1]);
  return n > 0 && n <= 50 ? n : null;
}
