/** Narrower property types that a wide type also finds. The database uses the same list in type_matches(). */
const WIDER: Record<string, string[]> = {
  Houses: ["Villas", "Townhouses", "Maisonettes", "Bungalows", "Duplexes"],
  Apartments: ["Flats", "Studio Apartments", "Bedsitters", "Penthouses", "Duplexes"],
  "Land / Plots": ["Residential Plots", "Commercial Plots", "Agricultural Land", "Industrial Land", "Mixed-Use Land", "Beach Plots", "Investment Land", "Ranches", "Farms"],
  Commercial: ["Commercial Buildings", "Commercial Plots", "Office Spaces", "Shops", "Retail Spaces", "Warehouses", "Godowns", "Industrial Properties", "Business Premises", "Restaurants", "Petrol Stations"],
  Shops: ["Retail Spaces"],
  Warehouses: ["Godowns"],
  Farms: ["Agricultural Land", "Ranches"],
};

/** True when a property of type `actual` should appear for someone who chose `wanted`. */
export const typeMatches = (wanted: string, actual: string): boolean =>
  wanted === actual || !!WIDER[wanted]?.includes(actual);
