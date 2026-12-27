import { placeName } from "@/lib/place";
import { fromPrice, unitLabel } from "@/lib/units";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Bed, Bath, Maximize, MapPin, Heart, GitCompare, ShieldCheck, Star, Compass } from "lucide-react";
import { formatKsh, type Property } from "@/lib/mock-data";
import { useFavorites } from "@/hooks/use-favorites";
import { useCompare } from "@/hooks/use-compare";
import { useListingOwner } from "@/hooks/use-listing-owner";
import { VerifiedTick } from "@/components/site/VerifiedBadge";
import { normalizedPrice } from "@/lib/measure";

import { LatestPriceChangeBadge } from "@/components/property/PriceChangeBadge";

/** First sentence of the description, for the card. */
export function firstSentence(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  // Very short pieces are usually abbreviations such as "Approx." or "St.", so keep reading.
  for (const m of clean.matchAll(/[.!?](?=\s+[^a-z\s]|$)/g)) {
    if (m.index >= 25 && !/\b(St|Rd|No|Approx|Ltd|Dr|Mr|Mrs|Ave)$/i.test(clean.slice(0, m.index))) return clean.slice(0, m.index + 1);
  }
  return clean;
}

export function PropertyCard({ p, distanceKm }: { p: Property; distanceKm?: number | null }) {
  const { isFavorite, toggle } = useFavorites();
  const { has, toggle: toggleCompare } = useCompare();
  const fav = isFavorite(p.id);
  const cmp = has(p.id);
  const perUnit = normalizedPrice(p.price, p.size, p.priceSuffix, p.type);
  const { data: owner } = useListingOwner(p.ownerId);
  const units = p.units ?? [];
  const several = units.length > 1;
  const excerpt = firstSentence(p.description);
  return (
    <div className="group relative h-full rounded-2xl overflow-hidden bg-card border border-border shadow-soft hover:shadow-glow hover:-translate-y-0.5 transition-all">
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-2">
        <button
          type="button"
          aria-label={fav ? "Remove from favorites" : "Save to favorites"}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(p.id); }}
          className="grid h-9 w-9 place-items-center rounded-full bg-background/95 backdrop-blur shadow-soft hover:scale-110 transition-transform"
        >
          <Heart className={"h-4 w-4 " + (fav ? "fill-secondary text-secondary" : "text-foreground/70")} />
        </button>
        <button
          type="button"
          aria-label={cmp ? "Remove from compare" : "Add to compare"}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleCompare(p.id); }}
          className={"grid h-9 w-9 place-items-center rounded-full backdrop-blur shadow-soft hover:scale-110 transition-transform " + (cmp ? "bg-primary text-primary-foreground" : "bg-background/95")}
        >
          <GitCompare className="h-4 w-4" />
        </button>
      </div>
      <Link to="/properties/$id" params={{ id: p.slug ?? p.id }} aria-label={`View details for ${p.title}`} className="flex h-full flex-col">
        <div className="relative aspect-[4/3] shrink-0 overflow-hidden">
          <img src={p.image} alt={p.title} loading="lazy" decoding="async" width={640} height={480} className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500" />
          <div className="absolute top-3 left-3 flex gap-2 flex-wrap max-w-[70%]">
            <span className="rounded-full bg-secondary text-secondary-foreground text-xs font-semibold px-3 py-1">{p.category}</span>
            {p.featured && <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-white text-xs font-semibold px-3 py-1 shadow-md"><Star className="h-3 w-3 fill-current" /> Featured</span>}
            {p.verified && <span className="inline-flex items-center gap-1 rounded-full bg-primary text-primary-foreground text-xs font-semibold px-3 py-1"><ShieldCheck className="h-3 w-3" /> Verified</span>}
          </div>
        </div>
        <div className="flex flex-1 flex-col p-5">
          {p.ownerId && owner !== null && (
            <div className="relative z-[1] -mt-10 mb-3 flex items-end gap-2.5" data-testid="listing-owner">
              <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border-4 border-card bg-primary-soft text-base font-bold text-primary shadow-soft">
                {owner?.logo
                  ? <img src={owner.logo} alt="" loading="lazy" className="h-full w-full bg-white object-contain" />
                  : owner?.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
              </span>
              <span className="min-w-0 truncate pb-0.5 text-xs font-semibold text-foreground/80">{owner?.name}</span>
              {owner?.verified && <VerifiedTick showLabel={false} className="mb-0.5 !px-1" />}
            </div>
          )}
          <h3 className="font-semibold text-base leading-snug line-clamp-2">{p.title}</h3>
          {excerpt && <p className="mt-1.5 text-sm text-muted-foreground line-clamp-2">{excerpt}</p>}
          <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" /> {placeName(p.area, p.town, p.county)}
          </div>
          <div className="mt-3 flex items-baseline gap-2 flex-wrap">
            <span className="text-lg font-bold text-primary">
              {several && <span className="text-xs font-medium text-muted-foreground">{fromPrice(units)}</span>}{formatKsh(p.price)}<span className="text-xs font-medium text-muted-foreground">{p.priceSuffix ?? ""}</span>
            </span>
            <LatestPriceChangeBadge propertyId={p.id} compact />
            {perUnit && (
              <span className="rounded-full bg-muted text-[11px] font-semibold px-2 py-0.5 text-muted-foreground" title="Worked out from the price and size, to help you compare">
                {perUnit.label}
              </span>
            )}
          </div>
          {several && (
            <ul className="mt-2 space-y-1 text-xs" aria-label="Sizes and prices">
              {units.slice(0, units.length > 4 ? 3 : 4).map((u) => (
                <li key={u.size} className="flex items-baseline justify-between gap-3">
                  <span className="text-muted-foreground">{unitLabel(u.size)}</span>
                  <span className="font-semibold">{formatKsh(u.price)}</span>
                </li>
              ))}
              {units.length > 4 && <li className="font-medium text-primary">+ {units.length - 3} more sizes</li>}
            </ul>
          )}
          <div className="mt-3 pt-3 border-t border-border/70 flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
            {units.length === 1 && p.bedrooms === 0 && <span className="flex items-center gap-1"><Bed className="h-4 w-4" /> {unitLabel(units[0].size)}</span>}
            {!several && p.bedrooms > 0 && <span className="flex items-center gap-1"><Bed className="h-4 w-4" /> {p.bedrooms}</span>}
            {p.bathrooms > 0 && <span className="flex items-center gap-1"><Bath className="h-4 w-4" /> {p.bathrooms}</span>}
            {p.size && <span className="flex items-center gap-1"><Maximize className="h-4 w-4" /> {p.size}</span>}
            {typeof distanceKm === "number" && (
              <span className="flex items-center gap-1 text-primary font-semibold"><Compass className="h-4 w-4" /> {distanceKm < 1 ? "<1" : distanceKm.toFixed(1)} km</span>
            )}
          </div>
          <div className="mt-auto pt-4">
            <span className="btn-primary w-full justify-center !py-2.5 text-sm group-hover:brightness-110">View property <ArrowRight className="h-4 w-4" /></span>
          </div>
        </div>
      </Link>
    </div>
  );
}
