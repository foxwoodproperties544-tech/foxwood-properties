// Logos and photos from each company's own website. The owner of Foxwood confirmed on
// 20 December 2026 that every listed company agreed to this. If a company withdraws,
// delete its line here and its files in src/assets/companies.
const files = import.meta.glob<string>("../assets/companies/*.{png,jpg}", { eager: true, query: "?url", import: "default" });

const SLUGS: Record<string, string> = {
  "HassConsult Real Estate": "hassconsult",
  "Sarova Hotels & Resorts": "sarova",
  "Mi Vida Homes": "mi-vida",
  "Tatu City": "tatu-city",
  "Knight Frank Kenya": "knight-frank",
  "Serena Hotels": "serena",
  "Unity Homes": "unity",
  "Haven Suites": "haven",
  "Superior Homes Kenya PLC": "superior",
  "PrideInn Hotels, Resorts & Camps": "prideinn",
  "Tilisi Developments PLC": "tilisi",
  "Pam Golding Properties Kenya": "pam-golding",
  "Landmark Realtors Ltd": "landmark",
  "Ramani Geosystems": "ramani",
  "GeoEdge Land Surveyors": "geoedge",
  "Wangui Kuria & Co. Advocates": "wangui-kuria",
  "Tysons Limited": "tysons",
  "Advent Valuers Limited": "advent-valuers",
  "Villa Care Limited": "villa-care",
  "Metrocosmo Limited": "metrocosmo",
};

/** The company's own logo and cover photo, when we have them. */
export function companyMedia(name: string): { logo?: string; cover?: string; photos: string[] } {
  const slug = SLUGS[name];
  if (!slug) return { photos: [] };
  return {
    logo: files[`../assets/companies/${slug}-logo.png`],
    cover: files[`../assets/companies/${slug}-cover.jpg`],
    // Photo 1 is the large one at the top of the company's page.
    photos: [1, 2, 3, 4, 5].map((n) => files[`../assets/companies/${slug}-photo-${n}.jpg`]).filter(Boolean),
  };
}
