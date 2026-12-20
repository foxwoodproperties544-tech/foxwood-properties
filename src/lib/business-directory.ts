import { whatsappUrl } from "@/lib/support";

// Property service companies shown on /directory.
// Facts only, taken from each company's own page or the official Kenya Gazette.
// Logos and photos live in company-media.ts. Do not add reviews or words such as "verified" or "licensed":
// licences have not been checked. To remove a company, delete its entry.

export const DIRECTORY_CATEGORIES = [
  "Homes",
  "Land",
  "Hotels",
  "Short stays",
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
  county: "Nairobi" | "Kiambu" | "Kajiado" | "Machakos" | "Mombasa";
  phone?: string;
  email?: string;
  website?: string;
  /** Shown with the gold "Featured" badge because Foxwood chose it. Nobody pays for this. */
  staffSelected?: boolean;
  /** Paid places only: 1, 2 or 3 in the "Top companies · Sponsored" row. */
  sponsoredRank?: 1 | 2 | 3;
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

// Shown in this order everywhere. Well-known companies come first; nobody has paid
// for a position. If that changes, paid entries must be labelled as sponsored.
export const DIRECTORY_COMPANIES: DirectoryCompany[] = [
  {
    name: "HassConsult Real Estate",
    staffSelected: true,
    categories: ["Estate agency", "Land"],
    services: "Houses, apartments, land and commercial property for sale and to let",
    address: "ABC Place, Waiyaki Way, Nairobi",
    county: "Nairobi",
    phone: "+254 709 479 000",
    email: "hello@hassconsult.com",
    website: "https://www.hassconsult.com",
    source: own("https://www.hassconsult.com"),
  },
  {
    name: "Sarova Hotels & Resorts",
    staffSelected: true,
    categories: ["Hotels"],
    services: "Hotels, beach resort and safari lodges across Kenya",
    address: "Central Reservations, Valley Road, Nairobi",
    county: "Nairobi",
    phone: "+254 709 111 000",
    email: "centralreservations@sarovahotels.com",
    website: "https://www.sarovahotels.com",
    source: own("https://www.sarovahotels.com"),
  },
  {
    name: "Mi Vida Homes",
    staffSelected: true,
    categories: ["Homes"],
    services: "Apartments, duplexes, villas and townhouses in and around Nairobi",
    address: "1st Floor, Business Park, Garden City, Thika Superhighway, Nairobi",
    county: "Nairobi",
    phone: "+254 722 123 000",
    email: "info@mividahomes.com",
    website: "https://mividahomes.com",
    source: own("https://mividahomes.com"),
  },
  {
    name: "Tatu City",
    staffSelected: true,
    categories: ["Land", "Homes"],
    services: "Residential plots, apartments and business space",
    address: "Tatu House, off Ruiru-Kiambu Road, Tatu City",
    county: "Kiambu",
    phone: "+254 20 513 1000",
    website: "https://www.tatucity.com",
    source: own("https://www.tatucity.com"),
  },
  {
    name: "Knight Frank Kenya",
    staffSelected: true,
    categories: ["Estate agency", "Valuation", "Property management"],
    services: "Residential and commercial sales, lettings, valuation and property management",
    address: "Nairobi",
    county: "Nairobi",
    website: "https://www.knightfrank.co.ke",
    source: own("https://www.knightfrank.co.ke"),
  },
  {
    name: "Serena Hotels",
    staffSelected: true,
    categories: ["Hotels"],
    services: "Hotels, beach resort, safari lodges and camps",
    address: "Williamson House, 4th Floor, 4th Ngong Avenue, Nairobi",
    county: "Nairobi",
    phone: "+254 709 998 333",
    email: "marketing.kenya@serenahotels.com",
    website: "https://www.serenahotels.com",
    source: own("https://www.serenahotels.com/contact-us"),
  },
  {
    name: "Unity Homes",
    staffSelected: true,
    categories: ["Homes"],
    services: "Apartments and townhouses in Tatu City",
    address: "Tatu City, Ruiru",
    county: "Kiambu",
    phone: "+254 701 550 550",
    email: "sales@unityhomes.co.ke",
    website: "https://unityhomes.co.ke",
    source: own("https://unityhomes.co.ke"),
  },
  {
    name: "Haven Suites",
    categories: ["Short stays"],
    services: "Furnished short-stay apartments in Mombasa, Diani and Nairobi",
    address: "Mombasa and Nairobi",
    county: "Mombasa",
    phone: "+254 702 898 694",
    website: "https://havensuitesbnb.com",
    source: own("https://havensuitesbnb.com"),
  },
  {
    name: "Superior Homes Kenya PLC",
    categories: ["Homes", "Land"],
    services: "Homes in gated communities, holiday homes and plots",
    address: "Greenpark Estate, Athi River",
    county: "Machakos",
    phone: "+254 713 888 333",
    email: "info@superiorhomes.co.ke",
    website: "https://superiorhomes.co.ke",
    source: own("https://superiorhomes.co.ke"),
  },
  {
    name: "PrideInn Hotels, Resorts & Camps",
    categories: ["Hotels"],
    services: "Hotels and resorts in Nairobi, Mombasa, Diani and Masai Mara",
    address: "Lantana Road, Westlands, Nairobi",
    county: "Nairobi",
    phone: "+254 709 532 000",
    email: "website@prideinn.co.ke",
    website: "https://www.prideinnhotels.com",
    source: own("https://www.prideinnhotels.com"),
  },
  {
    name: "Tilisi Developments PLC",
    categories: ["Land", "Homes"],
    services: "Serviced land for developers, villas and homes",
    address: "Ngecha Chunga Mali Road, off Nairobi-Nakuru Highway",
    county: "Kiambu",
    phone: "+254 734 244 713",
    website: "https://www.tilisi.co.ke",
    source: own("https://www.tilisi.co.ke"),
  },
  {
    name: "Pam Golding Properties Kenya",
    categories: ["Estate agency", "Property management"],
    services: "Residential and commercial sales, lettings and property management",
    address: "10th Floor, Fortis Tower, Woodvale Grove, Westlands, Nairobi",
    county: "Nairobi",
    website: "https://www.pamgolding.co.ke",
    source: own("https://www.pamgolding.co.ke"),
  },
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
  {
    name: "Tysons Limited",
    categories: ["Valuation", "Estate agency", "Property management"],
    services: "Valuation, estate agency and managing agents",
    address: "1st Floor, Jubilee Insurance House, Wabera Street, Nairobi",
    county: "Nairobi",
    phone: "+254 722 207 403",
    email: "info@tysons.co.ke",
    website: "https://www.tysons.co.ke",
    source: own("https://www.tysons.co.ke"),
  },
  {
    name: "Advent Valuers Limited",
    categories: ["Valuation", "Estate agency", "Property management"],
    services: "Valuation, estate agency, property and facilities management",
    address: "Jabavu Road and Jabavu Lane junction, Hurlingham, Nairobi",
    county: "Nairobi",
    phone: "+254 722 831 432",
    email: "info@adventvaluers.co.ke",
    website: "https://www.adventvaluers.co.ke",
    source: own("https://www.adventvaluers.co.ke"),
  },
  {
    name: "Villa Care Limited",
    categories: ["Estate agency"],
    services: "Estate agency company",
    address: "New Rehema House, 6th Floor, Rhapta Road, Westlands, Nairobi",
    county: "Nairobi",
    phone: "+254 721 325 902",
    email: "info@villacarekenya.com",
    website: "https://villacarekenya.com",
    source: own("https://villacarekenya.com"),
  },
  {
    name: "Metrocosmo Limited",
    categories: ["Valuation", "Estate agency", "Property management"],
    services: "Valuation, property management and estate agency",
    address: "Hughes Building, Nairobi",
    county: "Nairobi",
    phone: "+254 721 737 093",
    email: "info@metrocosmo.com",
    website: "https://metrocosmo.com",
    source: own("https://metrocosmo.com"),
  },
  gazetted("Chabrin Agencies Limited", "P.O. Box 16659-00620, Nairobi"),
  gazetted("Chartered Management and Town Realtors Limited", "P.O. Box 1935-00232, Ruiru", "Kiambu"),
  gazetted("Ebony Estates Limited", "P.O. Box 38140-00100, Nairobi"),
  gazetted("Geoner Systems Limited", "P.O. Box 36672-00100, Nairobi"),
  gazetted("Havilaplus Estates Limited", "P.O. Box 1201-00502, Karen"),
  gazetted("Icon Valuers Limited", "P.O. Box 1916-00200, Nairobi"),
  gazetted("Kenstate Valuers Limited", "P.O. Box 3776-00200, Nairobi"),
  gazetted("Liaison Valuers Limited", "P.O. Box 51127-00100, Nairobi"),
  gazetted("Lustman & Co (1990) Limited", "P.O. Box 46849-00100, Nairobi"),
  gazetted("Milligan Valuers Limited", "P.O. Box 21789-00100, Nairobi"),
  gazetted("Morgan Wright Limited", "P.O. Box 51743-00100, Nairobi"),
  gazetted("Nile Real Appraisers EA Limited", "P.O. Box 10724-00400, Nairobi"),
  gazetted("Paragon Property Consultants Limited", "P.O. Box 43499-00100, Nairobi"),
  gazetted("Transcountry Valuers Limited", "P.O. Box 8712-00300, Nairobi"),
  gazetted("Value Line Consulting Limited", "P.O. Box 50609-00100, Nairobi"),
];

/** Companies in the paid row, best position first. Empty until a company pays. */
export const SPONSORED_COMPANIES = DIRECTORY_COMPANIES
  .filter((c) => c.sponsoredRank)
  .sort((a, b) => a.sponsoredRank! - b.sponsoredRank!);

/** Shown wherever companies are listed, so visitors know how they were chosen. */
export const POSITION_NOTE = SPONSORED_COMPANIES.length
  ? "Companies marked Sponsored paid for their position. Featured companies were chosen by Foxwood staff and did not pay."
  : "Featured companies were chosen by Foxwood staff and nobody has paid for a position.";

/** Web address part for a company's own page, e.g. "mi-vida-homes". */
export const companySlug = (name: string) =>
  name.toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const BY_SLUG = new Map(DIRECTORY_COMPANIES.map((c) => [companySlug(c.name), c]));
export const companyBySlug = (slug: string) => BY_SLUG.get(slug);

const pageUrl = (name: string) => `https://www.foxwoodproperties.co.ke/directory/${companySlug(name)}`;
export const removeUrl = (name: string) =>
  whatsappUrl(`Hello Foxwood Properties. Please remove ${name} from your directory: ${pageUrl(name)}`);
