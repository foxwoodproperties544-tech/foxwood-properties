import { useQuery } from "@tanstack/react-query";
import { companySlug } from "@/lib/business-directory";
import { companyPagesQuery } from "@/lib/company-pages";

/** The changes a company made to its own page, if any. All cards share one request. */
export function useCompanyPage(name: string) {
  const { data } = useQuery(companyPagesQuery);
  const slug = companySlug(name);
  return data?.find((r) => r.slug === slug);
}
