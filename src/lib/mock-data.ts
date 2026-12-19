import p1 from "@/assets/p1.jpg";
import p2 from "@/assets/p2.jpg";
import p3 from "@/assets/p3.jpg";
import p4 from "@/assets/p4.jpg";
import p5 from "@/assets/p5.jpg";
import p6 from "@/assets/p6.jpg";

export type Category = "For Sale" | "For Rent" | "For Lease";
export type PropertyType =
  | "Land / Plots" | "Houses" | "Apartments" | "Airbnbs"
  | "Commercial" | "Office Spaces" | "Shops" | "Warehouses"
  | "Farms" | "Holiday Homes" | "Hotels";

export interface Property {
  id: string;
  slug?: string;
  title: string;
  price: number;
  priceSuffix?: string;
  category: Category;
  type: PropertyType;
  county: string;
  town: string;
  area: string;
  bedrooms: number;
  bathrooms: number;
  size: string;
  image: string;
  images?: string[];
  featured?: boolean;
  verified?: boolean;
  description: string;
  features: string[];
  amenities: string[];
  lat?: number | null;
  lng?: number | null;
}

export { KENYA_COUNTIES as counties } from "./kenya-locations-data";

export const locations = [
  { name: "Nairobi", img: p2 },
  { name: "Kiambu", img: p1 },
  { name: "Kitengela", img: p4 },
  { name: "Syokimau", img: p2 },
  { name: "Ngong", img: p3 },
  { name: "Juja", img: p1 },
  { name: "Mombasa", img: p6 },
  { name: "Machakos", img: p3 },
  { name: "Thika", img: p1 },
  { name: "Naivasha", img: p4 },
  { name: "Nakuru", img: p2 },
  { name: "Eldoret", img: p3 },
  { name: "Kisumu", img: p6 },
  { name: "Nyeri", img: p5 },
  { name: "Nanyuki", img: p4 },
  { name: "Diani", img: p6 },
  { name: "Malindi", img: p6 },
  { name: "Kilifi", img: p5 },
  { name: "Karen", img: p2 },
  { name: "Runda", img: p2 },
  { name: "Westlands", img: p2 },
  { name: "Kileleshwa", img: p2 },
  { name: "Lavington", img: p2 },
  { name: "Ruiru", img: p1 },
];

export const testimonials = [
  { name: "Mercy W.", role: "Homeowner, Kitengela", quote: "Foxwood made buying my first home effortless. The agent was patient and honest — I felt guided every step." },
  { name: "James O.", role: "Investor, Nairobi", quote: "I've bought two plots through Foxwood. Verified titles, no games. This is how real estate should feel." },
  { name: "Aisha K.", role: "Tenant, Westlands", quote: "Found my apartment in a weekend. The listings are accurate and the team responds fast." },
];

export const categoryCards = [
  { title: "Land & Plots", img: p3, type: "Land / Plots" },
  { title: "Apartments", img: p2, type: "Apartments" },
  { title: "Houses", img: p1, type: "Houses" },
  { title: "Airbnbs", img: p6, type: "Airbnbs" },
  { title: "Hotels", img: p5, type: "Hotels" },
  { title: "Commercial", img: p5, type: "Commercial" },
];

export function formatKsh(n: number) {
  return "KSh " + n.toLocaleString("en-KE");
}
