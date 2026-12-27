/**
 * Airbnbs, hotels and holiday homes often have several sizes at one address, each with its own price.
 * They are kept in properties.details.units. The listing's own price is the lowest one, and its bedrooms the largest,
 * so sorting, saved searches and alerts keep working.
 */
export interface Unit { size: string; price: number }

const HOMES = [["studio", "Studio", 0], ["1br", "1 bedroom", 1], ["2br", "2 bedrooms", 2], ["3br", "3 bedrooms", 3], ["4br", "4 bedrooms", 4], ["5br", "5 bedrooms", 5]] as const;
const ROOMS = [["single", "Single room", 0], ["double", "Double room", 0], ["twin", "Twin room", 0], ["family", "Family room", 0], ["suite", "Suite", 0]] as const;
const ALL = [...ROOMS, ...HOMES].map(([key, label, beds]) => ({ key: key as string, label: label as string, beds: beds as number }));

const STAYS = ["Airbnbs", "Hotels", "Holiday Homes"];
export const isStay = (type: string) => STAYS.includes(type);
/** Sizes are for places people stay in, not for a whole hotel that is on sale. */
export const usesUnits = (type: string, category: string) => isStay(type) && category !== "For Sale";
export const unitChoices = (type: string) => ALL.filter((u) => type === "Hotels" || !ROOMS.some(([k]) => k === u.key));
export const unitLabel = (size: string) => ALL.find((u) => u.key === size)?.label ?? size;
export const unitBeds = (size: string) => ALL.find((u) => u.key === size)?.beds ?? 0;

/** Only known sizes with a real price, once each, always in the same order. */
export function readUnits(details: unknown): Unit[] {
  const raw = (details as { units?: unknown } | null)?.units;
  if (!Array.isArray(raw)) return [];
  return ALL.flatMap(({ key }) => {
    const u = raw.find((x) => x && typeof x === "object" && (x as Unit).size === key) as Unit | undefined;
    const price = Math.round(Number(u?.price));
    return u && Number.isFinite(price) && price > 0 && price < 1e10 ? [{ size: key, price }] : [];
  });
}

export const lowestPrice = (units: Unit[]) => Math.min(...units.map((u) => u.price));
export const mostBeds = (units: Unit[]) => Math.max(0, ...units.map((u) => unitBeds(u.size)));

type Priced = { price: number; bedrooms: number; units?: Unit[] };
/** True when one size meets the price and the bedrooms together, so "2 bedrooms under 4,000" never matches a cheap studio. */
export function fitsPriceAndBeds(p: Priced, min?: number, max?: number, beds?: number): boolean {
  const options = p.units?.length ? p.units.map((u) => ({ price: u.price, beds: unitBeds(u.size) })) : [{ price: p.price, beds: p.bedrooms }];
  return options.some((o) => (!min || o.price >= min) && (!max || o.price <= max) && (!beds || o.beds >= beds));
}

/** "From " when there is more than one price. */
export const fromPrice = (units?: Unit[]) => ((units?.length ?? 0) > 1 ? "From " : "");

export const STAY_PERIODS = [["/night", "per night"], ["/week", "per week"], ["/mo", "per month"]] as const;
/** What was typed before ("/day", "per night") is kept when it is not one of the usual periods. */
export const isUsualPeriod = (suffix: string) => STAY_PERIODS.some(([v]) => v === suffix);
