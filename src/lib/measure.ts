/** Size parsing + normalized ("price per unit") helpers used across search and cards. */

const SQFT_PER_ACRE = 43560;

const SQFT_PER_HECTARE = 107639;
const SQFT_PER_SQM = 10.7639;

/** "1 1/2", "1/8", "2.5" or "100". */
const NUM = String.raw`(\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d*\.?\d+)`;
const ACRES = new RegExp(NUM + String.raw`\s*-?\s*(?:of\s+)?(?:an?\s+)?acres?\b`);
const HECTARES = new RegExp(NUM + String.raw`\s*-?\s*(?:hectares?|ha)\b`);
const LENGTH = String.raw`\s*(ft|feet|foot|m|metres?|meters?|')?\s*`;
const PLOT = new RegExp(String.raw`(\d*\.?\d+)` + LENGTH + String.raw`(?:x|×|\*|by)\s*(\d*\.?\d+)` + LENGTH);
const SQM = new RegExp(NUM + String.raw`\s*(?:sq\.?\s*m|square\s*met|m²|m2)`);
const SQFT = new RegExp(NUM + String.raw`\s*(?:sq\.?\s*f|square\s*f|ft²|ft2)`);

function tidy(size: string): string {
  return size
    .toLowerCase()
    .replace(/(\d),(?=\d{3})/g, "$1")
    .replace(/½/g, " 1/2")
    .replace(/¼/g, " 1/4")
    .replace(/¾/g, " 3/4")
    .replace(/⅛/g, " 1/8")
    .replace(/\bhalf\b/g, "1/2")
    .replace(/\bquarter\b/g, "1/4")
    .replace(/\s+/g, " ")
    .trim();
}

function toNumber(text: string): number {
  const m = text.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  return m ? Number(m[1] ?? 0) + Number(m[2]) / Number(m[3]) : parseFloat(text);
}

/**
 * Parse a free-text listing size ("1/8 acre", "50 × 100 ft (1/8 acre)", "1,200 sqft", "500 m²")
 * into square feet. A size in acres is used first, because plots are sold by the acre in Kenya.
 */
export function parseSizeToSqft(size?: string | null): number | null {
  if (!size) return null;
  const s = tidy(size);
  const found = (re: RegExp, times: number) => {
    const m = s.match(re);
    return m ? toNumber(m[1]) * times : null;
  };
  const plot = s.match(PLOT);
  const metres = plot ? (plot[4] ?? plot[2] ?? "").startsWith("m") : false;
  const sqft =
    found(ACRES, SQFT_PER_ACRE) ??
    found(HECTARES, SQFT_PER_HECTARE) ??
    found(SQM, SQFT_PER_SQM) ??
    found(SQFT, 1) ??
    (plot ? Number(plot[1]) * Number(plot[3]) * (metres ? SQFT_PER_SQM : 1) : null) ??
    // A number on its own is taken as square feet, unless it is too small to be a real size.
    (/^\d+(\.\d+)?$/.test(s) && Number(s) >= 100 ? Number(s) : null);
  return sqft && isFinite(sqft) && sqft >= 1 ? Math.round(sqft) : null;
}

/** "1/8 and 1/4 acre" or "500 - 900 sqft": one price cannot be shared out over several sizes. */
function severalSizes(size: string): boolean {
  return /\d[^\d(]*?(?:\s-\s|–|\bto\b|\band\b|\bor\b|&|,|\d-)\s*\d/.test(tidy(size).replace(/\(.*?\)/g, "")) || /\d-\d/.test(size);
}

const isLand = (type?: string | null) => /land|plot|farm|ranch/i.test(type ?? "");

export interface NormalizedPrice {
  /** Price per square foot. */
  perSqft: number;
  /** Price per acre (land-style listings). */
  perAcre: number;
  /** Short display string, unit chosen to suit the listing size. */
  label: string;
}

function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return String(Math.round(n));
}

/**
 * Price per unit so listings of different sizes can be compared like-for-like.
 * Land and plots are quoted per acre and buildings per square foot of floor. A building whose
 * size is its plot ("1/4 acre") gets none, because the price is mostly for the house.
 */
export function normalizedPrice(price?: number | null, size?: string | null, suffix?: string | null, type?: string | null): NormalizedPrice | null {
  const sqft = parseSizeToSqft(size);
  if (!size || !price || !sqft || price <= 0 || severalSizes(size)) return null;
  const land = isLand(type);
  if (!land && (ACRES.test(tidy(size)) || HECTARES.test(tidy(size)) || PLOT.test(tidy(size)))) return null;
  const perSqft = price / sqft;
  const perAcre = perSqft * SQFT_PER_ACRE;
  const per = suffix?.trim() ? ` ${suffix.trim()}` : "";
  const label = land ? `KSh ${compact(perAcre)}/acre${per}` : `KSh ${compact(perSqft)}/sqft${per}`;
  return { perSqft, perAcre, label };
}
