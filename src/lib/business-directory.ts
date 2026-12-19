// Property service companies shown on /directory.
// Facts only, taken from each company's own page or the official Kenya Gazette.
// Do not add photos, logos, reviews, or words such as "verified" or "licensed":
// licences have not been checked. To remove a company, delete its entry.

export const DIRECTORY_CATEGORIES = [
  "Estate agency",
  "Valuation",
  "Property management",
  "Land surveying",
  "Property law",
] as const;
export type DirectoryCategory = (typeof DIRECTORY_CATEGORIES)[number];

export interface DirectoryCompany {
  name: string;
  categories: DirectoryCategory[];
  services: string;
  address: string;
  county: "Nairobi" | "Kiambu" | "Kajiado";
  phone?: string;
  email?: string;
  website?: string;
  /** Only add a logo the company has sent us or agreed to. */
  logo?: string;
  source: { label: string; url: string };
}

export const DIRECTORY_CHECKED_ON = "19 December 2026";

const GAZETTE = {
  label: "Kenya Gazette Notice 4433, 27 March 2026",
  url: "https://estateagentsboard.or.ke/official-publication-of-the-2026-kenya-gazette-registered-estate-agents-and-estate-agents-companies/",
};

const own = (url: string) => ({ label: "Company web page", url });

/** The Gazette prints only a company name and postal address. */
const gazetted = (
  name: string,
  address: string,
  county: DirectoryCompany["county"] = "Nairobi",
): DirectoryCompany => ({
  name,
  categories: ["Estate agency"],
  services: "Estate agency company",
  address,
  county,
  source: GAZETTE,
});

export const DIRECTORY_COMPANIES: DirectoryCompany[] = [
  {
    name: "Landmark Realtors Ltd",
    categories: ["Valuation", "Property management", "Estate agency"],
    services: "Property valuation, property management, sales and letting",
    address: "Le'Mac Building, 2nd Floor, off Church Road, Westlands, Nairobi",
    county: "Nairobi",
    phone: "+254 20 2220019",
    email: "info@landmark.co.ke",
    website: "https://www.landmark.co.ke",
    source: own("https://www.landmark.co.ke"),
  },
  {
    name: "Ramani Geosystems",
    categories: ["Land surveying"],
    services: "Land survey, aerial survey and mapping",
    address: "Wilken House, Wilson Airport, Langata Road, Nairobi",
    county: "Nairobi",
    phone: "+254 722 200 616",
    email: "info@ramani.co.ke",
    website: "https://www.ramani.co.ke",
    source: own("https://www.ramani.co.ke"),
  },
  {
    name: "Esteem Surveyors & Associates Ltd",
    categories: ["Land surveying"],
    services: "Land survey, subdivision and title processing",
    address: "Joppa House, 1st Floor, Room 201, Namanga Road, Kitengela",
    county: "Kajiado",
    phone: "+254 723 377 001",
    email: "info@esteemsurveyors.co.ke",
    website: "https://esteemsurveyorsassociates.yellowpageskenya.com/",
    source: own("https://esteemsurveyorsassociates.yellowpageskenya.com/"),
  },
  {
    name: "GeoEdge Land Surveyors",
    categories: ["Land surveying"],
    services: "Land survey, subdivision, boundary and topographical surveys",
    address: "Namanga Road, next to National Bank, Kitengela",
    county: "Kajiado",
    phone: "+254 768 524 443",
    website: "https://geoedge.co.ke",
    source: own("https://geoedge.co.ke"),
  },
  {
    name: "Wangui Kuria & Co. Advocates",
    categories: ["Property law"],
    services: "Conveyancing, real estate and property law",
    address: "BushGate Towers, 4th Floor, Suite 11, Ruiru",
    county: "Kiambu",
    phone: "+254 719 545 373",
    email: "info@wanguikuriaadvocates.co.ke",
    website: "https://wanguikuriaadvocates.co.ke",
    source: own("https://wanguikuriaadvocates.co.ke"),
  },
  gazetted("Advent Valuers Limited", "P.O. Box 50823-00100, Nairobi"),
  gazetted("Chabrin Agencies Limited", "P.O. Box 16659-00620, Nairobi"),
  gazetted("Chartered Management and Town Realtors Limited", "P.O. Box 1935-00232, Ruiru", "Kiambu"),
  gazetted("Ebony Estates Limited", "P.O. Box 38140-00100, Nairobi"),
  gazetted("Geoner Systems Limited", "P.O. Box 36672-00100, Nairobi"),
  gazetted("Havilaplus Estates Limited", "P.O. Box 1201-00502, Karen"),
  gazetted("Icon Valuers Limited", "P.O. Box 1916-00200, Nairobi"),
  gazetted("Kenstate Valuers Limited", "P.O. Box 3776-00200, Nairobi"),
  gazetted("Liaison Valuers Limited", "P.O. Box 51127-00100, Nairobi"),
  gazetted("Lustman & Co (1990) Limited", "P.O. Box 46849-00100, Nairobi"),
  gazetted("Metrocosmo Limited", "P.O. Box 40656, Nairobi"),
  gazetted("Milligan Valuers Limited", "P.O. Box 21789-00100, Nairobi"),
  gazetted("Morgan Wright Limited", "P.O. Box 51743-00100, Nairobi"),
  gazetted("Nile Real Appraisers EA Limited", "P.O. Box 10724-00400, Nairobi"),
  gazetted("Pam Golding Properties (Sandton International Limited)", "P.O. Box 66563-00800, Nairobi"),
  gazetted("Paragon Property Consultants Limited", "P.O. Box 43499-00100, Nairobi"),
  gazetted("Transcountry Valuers Limited", "P.O. Box 8712-00300, Nairobi"),
  gazetted("Tysons Limited", "P.O. Box 40228, Nairobi"),
  gazetted("Value Line Consulting Limited", "P.O. Box 50609-00100, Nairobi"),
  gazetted("Villa Care Limited", "P.O. Box 66331-00100, Nairobi"),
];
