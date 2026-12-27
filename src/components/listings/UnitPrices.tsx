import { isUsualPeriod, STAY_PERIODS, unitChoices, type Unit } from "@/lib/units";

export type UnitDraft = Record<string, string>;
export const draftFromUnits = (units: Unit[]): UnitDraft => Object.fromEntries(units.map((u) => [u.size, String(u.price)]));
/** Ticked sizes for this kind of listing, with the price as a number (0 when it is still empty). */
export const unitsFromDraft = (draft: UnitDraft, type: string): Unit[] =>
  unitChoices(type).filter((c) => c.key in draft).map((c) => ({ size: c.key, price: Math.round(Number(draft[c.key])) || 0 }));

interface Props {
  type: string;
  value: UnitDraft;
  onChange: (next: UnitDraft) => void;
  period: string;
  onPeriod: (suffix: string) => void;
  error?: string;
  note?: string;
}

const input = "w-full rounded-lg border border-border bg-field px-3 py-2 text-sm outline-none focus:border-primary";

/** Tick every size on offer and give each one its own price. */
export function UnitPrices({ type, value, onChange, period, onPeriod, error, note }: Props) {
  return (
    <fieldset className={`rounded-2xl border p-4 sm:p-5 ${error ? "border-destructive" : "border-border"}`} data-error={error ? true : undefined}>
      <legend className="px-2 text-sm font-bold">Sizes and prices *</legend>
      <p className="text-xs text-muted-foreground">Tick every size you have, then type the price of each one. They all show in this one listing.</p>
      {note && <p className="mt-2 text-xs font-medium text-secondary">{note}</p>}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {unitChoices(type).map(({ key, label }) => {
          const on = key in value;
          return (
            <div key={key} className={`flex min-h-[3.25rem] items-center gap-3 rounded-xl border px-3 py-2 ${on ? "border-primary bg-primary-soft/40" : "border-border"}`}>
              <label className="flex flex-1 cursor-pointer items-center gap-2.5 text-sm font-medium">
                <input type="checkbox" checked={on} className="h-4 w-4 accent-primary"
                  onChange={() => {
                    const next = { ...value };
                    if (on) delete next[key]; else next[key] = "";
                    onChange(next);
                  }} />
                {label}
              </label>
              {on && (
                <span className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">KSh</span>
                  <input type="number" min="1" inputMode="numeric" aria-label={`Price for ${label}`} placeholder="Price" value={value[key]}
                    onChange={(e) => onChange({ ...value, [key]: e.target.value })} className={`${input} !w-28`} />
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="unit-period" className="text-xs font-semibold text-foreground/80">These prices are</label>
        <select id="unit-period" value={period} onChange={(e) => onPeriod(e.target.value)} className={`${input} !w-auto`}>
          {STAY_PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          {!isUsualPeriod(period) && <option value={period}>{period || "not set"}</option>}
        </select>
      </div>
      {error && <p className="mt-3 text-xs text-destructive">{error}</p>}
    </fieldset>
  );
}

/** What is wrong with the ticked sizes, in plain words. */
export function unitError(units: Unit[]): string | undefined {
  if (!units.length) return "Tick at least one size and type its price";
  if (units.some((u) => u.price <= 0)) return "Type a price for every size you ticked";
}
