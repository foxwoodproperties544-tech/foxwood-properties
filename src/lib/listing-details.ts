// The facts Kenyan buyers ask about first. Stored in properties.details.
export const DETAIL_FIELDS = [
  { key: "title_deed", label: "Title deed", options: ["Ready title deed", "Title deed being processed", "Sectional title", "Share certificate", "Allotment letter", "No title deed yet"], saleOnly: true },
  { key: "tenure", label: "Freehold or leasehold", options: ["Freehold", "Leasehold"], saleOnly: true },
  { key: "access_road", label: "Access road", options: ["Tarmac", "Cabro", "Murram", "Earth road", "No road yet"] },
  { key: "water", label: "Water", options: ["Connected", "Borehole", "Nearby, not yet connected", "Rainwater or delivered", "No water yet"] },
  { key: "electricity", label: "Electricity", options: ["Connected", "Nearby, not yet connected", "Solar", "No electricity yet"] },
  { key: "boundary", label: "Boundary", options: ["Beacons in place", "Fenced", "Wall and gate", "Not marked yet"] },
  { key: "road_distance", label: "Distance to the main road", placeholder: "For example: 300 m from Katani Road" },
  { key: "landmark", label: "Nearest landmark", placeholder: "For example: 5 minutes from Katani shopping centre" },
] as const satisfies readonly { key: string; label: string; options?: readonly string[]; placeholder?: string; saleOnly?: boolean }[];

export type DetailKey = (typeof DETAIL_FIELDS)[number]["key"];
export type ListingDetails = Partial<Record<DetailKey, string>>;

const isLand = (type: string) => /land|plot|farm/i.test(type);

export const detailFieldsFor = (category: string) =>
  DETAIL_FIELDS.filter((f) => !("saleOnly" in f) || category === "For Sale");

/** Land for sale cannot be submitted without these: they are the first questions every buyer asks. */
export const requiredDetails = (category: string, type: string): DetailKey[] =>
  isLand(type) && category === "For Sale" ? ["title_deed", "access_road", "water", "electricity"] : [];

/** Only known fields, trimmed, with empty ones left out. */
export function cleanDetails(raw: unknown): ListingDetails {
  const out: ListingDetails = {};
  if (!raw || typeof raw !== "object") return out;
  for (const f of DETAIL_FIELDS) {
    const v = (raw as Record<string, unknown>)[f.key];
    if (typeof v === "string" && v.trim()) out[f.key] = v.trim().slice(0, 120);
  }
  return out;
}

/** What to show on the property page. Land for sale says "Ask the agent" rather than hiding a gap. */
export function shownDetails(raw: unknown, category: string, type: string) {
  const d = cleanDetails(raw);
  const required = requiredDetails(category, type);
  return detailFieldsFor(category)
    .filter((f) => d[f.key] || required.includes(f.key))
    .map((f) => ({ key: f.key, label: f.label, value: d[f.key] ?? "Ask the agent", known: !!d[f.key] }));
}

/** Reads a position from "‑1.38, 36.96" or a full Google Maps link. Null when it is not a place in Kenya. */
export function parseKenyaPin(text: string): { lat: number; lng: number } | null {
  const t = text.trim().replace(/[\u2011\u2212]/g, "-");
  const m = t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ?? t.match(/[@=](-?\d+\.\d+),\s*(-?\d+\.\d+)/) ?? t.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return inKenya(lat, lng) ? { lat, lng } : null;
}

export const inKenya = (lat: number, lng: number) => lat >= -4.9 && lat <= 5.1 && lng >= 33.8 && lng <= 42;
