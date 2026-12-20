import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { DIRECTORY_COMPANIES } from "@/lib/business-directory";
import { companyPositionsQuery, orderCompanies, positionNote } from "@/lib/company-positions";

/** All directory companies with paid positions applied. Without an answer from the server the normal order is shown. */
export function useDirectory() {
  const { data } = useQuery(companyPositionsQuery);
  return useMemo(() => {
    const companies = orderCompanies(DIRECTORY_COMPANIES, data ?? []);
    return { companies, top: companies.filter((c) => c.sponsoredRank), note: positionNote(companies.some((c) => c.sponsored)) };
  }, [data]);
}
