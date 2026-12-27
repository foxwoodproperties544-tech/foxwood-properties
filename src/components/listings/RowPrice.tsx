import { formatKsh } from "@/lib/mock-data";
import { readUnits, unitLabel } from "@/lib/units";

/** For admins: the price, or every size with its price, so nothing is approved unseen. */
export function RowPrice({ row }: { row: { price: number | string; price_suffix?: string | null; details?: unknown } }) {
  const units = readUnits(row.details);
  const suffix = row.price_suffix ?? "";
  if (!units.length) return <>{formatKsh(Number(row.price))}{suffix}</>;
  return <>{units.map((u) => `${unitLabel(u.size)}: ${formatKsh(u.price)}${suffix}`).join(" · ")}</>;
}
