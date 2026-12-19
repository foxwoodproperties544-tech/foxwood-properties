import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Building2, MapPin } from "lucide-react";
import { DIRECTORY_COMPANIES, type DirectoryCategory } from "@/lib/business-directory";

interface DirectoryPreviewProps {
  title: string;
  subtitle?: string;
  /** Show only companies offering at least one of these services. Omit for all. */
  categories?: DirectoryCategory[];
  /** Companies shown before the "Show all" button. */
  initial?: number;
  className?: string;
}

/** Short company cards linking to the full directory. */
export function DirectoryPreview({ title, subtitle, categories, initial = 12, className = "" }: DirectoryPreviewProps) {
  const [all, setAll] = useState(false);
  const companies = categories
    ? DIRECTORY_COMPANIES.filter((c) => c.categories.some((x) => categories.includes(x)))
    : DIRECTORY_COMPANIES;
  if (companies.length === 0) return null;
  const shown = all ? companies : companies.slice(0, initial);
  const service = categories?.length === 1 ? categories[0] : undefined;

  return (
    <section className={`container-page ${className}`} data-testid="directory-preview">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-secondary">Services directory</span>
          <h2 className="mt-1 text-2xl font-bold md:text-3xl">{title}</h2>
          {subtitle && <p className="mt-2 max-w-2xl text-muted-foreground">{subtitle}</p>}
        </div>
        <Link to="/directory" search={service ? { service } : {}} className="btn-ghost">
          Open directory <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {shown.map((c) => (
          <li key={c.name}>
            <Link
              to="/directory"
              search={{ q: c.name }}
              className="flex h-full items-start gap-3 rounded-2xl border border-border bg-card p-4 transition hover:border-primary/50 hover:shadow-soft"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                <Building2 className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold leading-snug">{c.name}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{c.services}</span>
                <span className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3 shrink-0 text-primary" /> {c.county} County
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {companies.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="btn-ghost mt-5">
          Show all {companies.length} companies
        </button>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        These companies are not Foxwood partners. We have not checked their licences.
      </p>
    </section>
  );
}
