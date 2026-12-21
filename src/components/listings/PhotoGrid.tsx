import { ChevronLeft, ChevronRight, Loader2, Star, X } from "lucide-react";

/** Pure helpers so the order logic can be tested. The first photo is the cover. */
export function makeCover(images: string[], i: number): string[] {
  if (i <= 0 || i >= images.length) return images;
  return [images[i], ...images.slice(0, i), ...images.slice(i + 1)];
}
export function movePhoto(images: string[], i: number, by: -1 | 1): string[] {
  const j = i + by;
  if (i < 0 || j < 0 || j >= images.length) return images;
  const next = [...images];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Photos of a listing: choose the cover, change the order, remove. Buttons stay visible on phones. */
export function PhotoGrid({ images, onChange, uploading = 0 }: { images: string[]; onChange: (next: string[]) => void; uploading?: number }) {
  if (images.length === 0 && uploading === 0) return null;
  const small = "grid h-8 w-8 place-items-center rounded-full bg-background/95 shadow text-foreground disabled:opacity-30";
  return (
    <div className="mt-4">
      {images.length > 1 && <p className="text-xs text-muted-foreground mb-2">The cover photo shows first on the listing card and in Google. Tap “Make cover” on any photo, or use the arrows to change the order.</p>}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {images.map((src, i) => (
          <div key={src + i} className={`relative aspect-square rounded-xl overflow-hidden border bg-muted ${i === 0 ? "border-primary ring-2 ring-primary/40" : "border-border"}`}>
            <img src={src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
            {i === 0
              ? <span className="absolute top-2 left-2 rounded-full bg-primary text-primary-foreground text-[10px] font-bold px-2 py-0.5">COVER</span>
              : (
                <button type="button" onClick={() => onChange(makeCover(images, i))}
                  className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-background/95 shadow px-2 py-1 text-[11px] font-semibold text-primary"
                  aria-label={`Make photo ${i + 1} the cover`}>
                  <Star className="h-3 w-3" /> Make cover
                </button>
              )}
            <button type="button" onClick={() => onChange(images.filter((_, j) => j !== i))}
              className="absolute top-2 right-2 grid h-7 w-7 place-items-center rounded-full bg-background/95 shadow" aria-label={`Remove photo ${i + 1}`}>
              <X className="h-3.5 w-3.5" />
            </button>
            {images.length > 1 && (
              <div className="absolute bottom-2 inset-x-2 flex justify-between">
                <button type="button" disabled={i === 0} onClick={() => onChange(movePhoto(images, i, -1))} className={small} aria-label={`Move photo ${i + 1} earlier`}><ChevronLeft className="h-4 w-4" /></button>
                <button type="button" disabled={i === images.length - 1} onClick={() => onChange(movePhoto(images, i, 1))} className={small} aria-label={`Move photo ${i + 1} later`}><ChevronRight className="h-4 w-4" /></button>
              </div>
            )}
          </div>
        ))}
        {Array.from({ length: uploading }).map((_, i) => (
          <div key={`u-${i}`} className="aspect-square rounded-xl border border-border bg-muted grid place-items-center">
            <Loader2 className="h-6 w-6 text-primary animate-spin" />
          </div>
        ))}
      </div>
    </div>
  );
}
