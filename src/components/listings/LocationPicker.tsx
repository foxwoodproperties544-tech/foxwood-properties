import { useEffect, useRef, useState } from "react";
import { Crosshair, MapPin, X } from "lucide-react";
import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap, Marker } from "leaflet";
import { coordsFor } from "@/lib/kenya-locations";
import { inKenya, parseKenyaPin } from "@/lib/listing-details";

interface Props {
  lat: string;
  lng: string;
  town: string;
  county: string;
  onChange: (lat: string, lng: string) => void;
}

/** Tap the map to drop a pin, drag it to move it, or paste a position from Google Maps. */
export function LocationPicker({ lat, lng, town, county, onChange }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const change = useRef(onChange);
  change.current = onChange;
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState("");
  const hasPin = lat !== "" && lng !== "" && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));

  const put = (a: number, b: number) => {
    if (!inKenya(a, b)) { setNote("That place is outside Kenya."); return; }
    setNote("");
    change.current(a.toFixed(6), b.toFixed(6));
  };

  useEffect(() => {
    let off = false;
    import("leaflet").then((mod) => {
      if (off || !box.current) return;
      const L = ((mod as any).default ?? mod) as typeof import("leaflet");
      leaflet.current = L;
      const m = L.map(box.current, { scrollWheelZoom: false }).setView([-0.5, 37.5], 6);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "&copy; OpenStreetMap contributors", maxZoom: 19 }).addTo(m);
      m.on("click", (e) => put(e.latlng.lat, e.latlng.lng));
      map.current = m;
      setReady(true);
    }).catch(() => setNote("The map could not load. You can still paste a position from Google Maps."));
    return () => { off = true; map.current?.remove(); map.current = null; marker.current = null; };
  }, []);

  // Without a pin, show the chosen town.
  useEffect(() => {
    if (!ready || hasPin || !map.current) return;
    const c = coordsFor(town, county);
    if (c) map.current.setView([c.lat, c.lng], 13);
  }, [ready, hasPin, town, county]);

  useEffect(() => {
    const L = leaflet.current, m = map.current;
    if (!ready || !L || !m) return;
    if (!hasPin) { marker.current?.remove(); marker.current = null; return; }
    const at: [number, number] = [Number(lat), Number(lng)];
    if (!marker.current) {
      const icon = L.divIcon({ className: "", iconSize: [32, 40], iconAnchor: [16, 38], html: '<svg width="32" height="40" viewBox="0 0 24 30" fill="#FE4C25" stroke="#fff" stroke-width="1.5"><path d="M12 1C6 1 2 5.4 2 11c0 7 10 18 10 18s10-11 10-18c0-5.6-4-10-10-10z"/><circle cx="12" cy="11" r="3.6" fill="#fff"/></svg>' });
      marker.current = L.marker(at, { icon, draggable: true, title: "Property position" }).addTo(m);
      marker.current.on("dragend", () => { const p = marker.current!.getLatLng(); put(p.lat, p.lng); });
      m.setView(at, Math.max(m.getZoom(), 15));
    } else {
      marker.current.setLatLng(at);
      if (!m.getBounds().contains(at)) m.setView(at, Math.max(m.getZoom(), 15));
    }
  }, [ready, hasPin, lat, lng]);

  function useMyPosition() {
    if (!navigator.geolocation) { setNote("This device cannot share its position."); return; }
    setNote("Finding your position…");
    navigator.geolocation.getCurrentPosition(
      (p) => put(p.coords.latitude, p.coords.longitude),
      () => setNote("We could not get your position. Allow location, or tap the map instead."),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground/80"><MapPin className="inline h-3 w-3" /> Map pin</span>
        <span className="flex gap-2">
          <button type="button" onClick={useMyPosition} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:border-primary hover:text-primary"><Crosshair className="h-3.5 w-3.5" /> I am at the property now</button>
          {hasPin && <button type="button" onClick={() => onChange("", "")} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:border-destructive hover:text-destructive"><X className="h-3.5 w-3.5" /> Remove pin</button>}
        </span>
      </div>
      <div ref={box} role="application" aria-label="Map: tap to place the property pin" className="relative z-0 mt-2 h-72 w-full overflow-hidden rounded-2xl border border-border bg-muted" />
      <p aria-live="polite" className={`mt-1.5 text-xs ${note ? "text-destructive" : "text-muted-foreground"}`}>
        {note || (hasPin ? "Pin placed. Drag it to move it. Visitors will see this exact spot." : "Tap the map where the property is. Visitors will see this exact spot, so place it nearby if the owner wants privacy.")}
      </p>
      <input
        aria-label="Paste a Google Maps position"
        placeholder="Or paste from Google Maps, for example -1.383300, 36.966700"
        className="mt-2 w-full rounded-lg border border-border bg-field px-4 py-2.5 text-sm outline-none focus:border-primary"
        onChange={(e) => {
          const v = e.target.value;
          if (!v.trim()) { setNote(""); return; }
          const p = parseKenyaPin(v);
          if (p) { put(p.lat, p.lng); e.target.value = ""; }
          else if (/goo\.gl/.test(v)) setNote("Short links hide the position. In Google Maps, hold your finger on the place and copy the two numbers shown.");
        }}
      />
    </div>
  );
}
