import type { DirectoryCompany } from "@/lib/business-directory";
import { mediaFor } from "@/lib/company-pages";
import { useCompanyPage } from "@/hooks/use-company-page";

// Dark enough for white text.
const COLORS = ["#0f766e", "#b45309", "#1d4ed8", "#9d174d", "#4d7c0f", "#6d28d9", "#b91c1c", "#0e7490", "#374151", "#a21caf"];
const SKIP = new Set(["limited", "ltd", "co", "and", "the", "ea", "plc", "kenya", "advocates", "hotels", "resorts", "camps", "homes"]);

export function companyInitials(name: string): string {
  const words = name
    .replace(/\(.*?\)/g, " ")
    .split(/[^A-Za-z0-9]+/)
    .filter((w) => w && !SKIP.has(w.toLowerCase()));
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? name).slice(0, 2)).toUpperCase();
}

function colorFor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

/** The company's logo when it has given us one, otherwise its initials. */
export function CompanyBadge({ company, className = "h-14 w-14 text-lg" }: { company: DirectoryCompany; className?: string }) {
  const logo = mediaFor(company.name, useCompanyPage(company.name)).logo;
  if (logo) {
    return (
      <img
        src={logo}
        alt={`${company.name} logo`}
        loading="lazy"
        className={`shrink-0 rounded-xl border border-border bg-white object-cover ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      data-testid="company-badge"
      style={{ backgroundColor: colorFor(company.name) }}
      className={`grid shrink-0 place-items-center rounded-xl font-bold tracking-wide text-white ${className}`}
    >
      {companyInitials(company.name)}
    </span>
  );
}
