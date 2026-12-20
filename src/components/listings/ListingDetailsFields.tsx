import { detailFieldsFor, requiredDetails, type DetailKey, type ListingDetails } from "@/lib/listing-details";

interface Props {
  category: string;
  type: string;
  value: ListingDetails;
  onChange: (next: ListingDetails) => void;
  missing?: DetailKey[];
}

const input = "mt-1 w-full rounded-lg border bg-field px-4 py-2.5 text-sm outline-none focus:border-primary";

/** Title deed, road, water, electricity and the other facts buyers ask about. */
export function ListingDetailsFields({ category, type, value, onChange, missing = [] }: Props) {
  const required = requiredDetails(category, type);
  return (
    <fieldset className="rounded-2xl border border-border p-4 sm:p-5">
      <legend className="px-2 text-sm font-bold">What buyers ask first</legend>
      <p className="text-xs text-muted-foreground">
        {required.length ? "Fields with a star are needed for land. " : ""}Choose only what is true today. Wrong details can get a listing removed.
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {detailFieldsFor(category).map((f) => {
          const bad = missing.includes(f.key) && !value[f.key];
          const id = `detail-${f.key}`;
          const cls = `${input} ${bad ? "border-destructive" : "border-border"}`;
          const set = (v: string) => onChange({ ...value, [f.key]: v });
          return (
            <div key={f.key} data-error={bad || undefined}>
              <label htmlFor={id} className="text-xs font-semibold text-foreground/80">{f.label}{required.includes(f.key) && " *"}</label>
              {"options" in f ? (
                <select id={id} value={value[f.key] ?? ""} onChange={(e) => set(e.target.value)} className={cls}>
                  <option value="">Choose…</option>
                  {f.options.map((o) => <option key={o}>{o}</option>)}
                </select>
              ) : (
                <input id={id} value={value[f.key] ?? ""} maxLength={120} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} className={cls} />
              )}
              {bad && <p className="mt-1 text-xs text-destructive">Please choose one</p>}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
