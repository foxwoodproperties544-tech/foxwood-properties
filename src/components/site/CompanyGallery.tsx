import { useState } from "react";
import { ChevronLeft, ChevronRight, Images } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

// Tile sizes from the "sm" breakpoint up, by number of photos. The first photo is always the large one.
const SPANS: Record<number, string[]> = {
  1: ["sm:col-span-4 sm:row-span-2"],
  2: ["sm:col-span-2 sm:row-span-2", "sm:col-span-2 sm:row-span-2"],
  3: ["sm:col-span-2 sm:row-span-2", "sm:col-span-2", "sm:col-span-2"],
  4: ["sm:col-span-2 sm:row-span-2", "sm:col-span-2", "", ""],
  5: ["sm:col-span-2 sm:row-span-2", "", "", "", ""],
};

/** Photo tiles at the top of a company page. Pressing one opens it large. */
export function CompanyGallery({ name, photos }: { name: string; photos: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const shown = photos.slice(0, 5);
  const spans = SPANS[shown.length] ?? [];
  const step = (by: number) => setOpen((i) => (i === null ? i : (i + by + photos.length) % photos.length));

  return (
    <div className="relative">
      <div className="grid gap-2 overflow-hidden rounded-2xl sm:h-[22rem] sm:grid-cols-4 sm:grid-rows-2">
        {shown.map((src, i) => (
          <button key={src} type="button" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1} of ${photos.length}`}
            className={`${i === 0 ? "h-56 sm:h-auto" : "hidden sm:block"} min-h-0 overflow-hidden ${spans[i]}`}>
            <img src={src} alt={i === 0 ? `${name}` : ""} fetchPriority={i === 0 ? "high" : undefined} className="h-full w-full object-cover transition duration-300 hover:scale-105" />
          </button>
        ))}
      </div>
      {photos.length > 1 && (
        <button type="button" onClick={() => setOpen(0)} className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-card px-4 py-2 text-sm font-semibold shadow-soft">
          <Images className="h-4 w-4" /> View {photos.length} photos
        </button>
      )}
      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-4xl p-3 sm:p-4" aria-describedby={undefined}>
          <DialogTitle className="pr-8 text-base">{name}{photos.length > 1 && open !== null ? ` · photo ${open + 1} of ${photos.length}` : ""}</DialogTitle>
          {open !== null && <img src={photos[open]} alt={`${name}, photo ${open + 1}`} className="max-h-[70vh] w-full rounded-xl object-contain" />}
          {photos.length > 1 && (
            <div className="flex justify-between">
              <button type="button" onClick={() => step(-1)} className="btn-ghost"><ChevronLeft className="h-4 w-4" /> Previous</button>
              <button type="button" onClick={() => step(1)} className="btn-ghost">Next <ChevronRight className="h-4 w-4" /></button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
