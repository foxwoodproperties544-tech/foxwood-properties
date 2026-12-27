import { bedroomsInTitle, needsBedrooms } from "@/lib/place";
import { isStay, lowestPrice, mostBeds, usesUnits } from "@/lib/units";
import { UnitPrices, unitError, unitsFromDraft, type UnitDraft } from "@/components/listings/UnitPrices";
import { createFileRoute, useNavigate, Link, Navigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PhotoGrid } from "@/components/listings/PhotoGrid";
import { useAuth } from "@/hooks/use-auth";
import { useRoles } from "@/hooks/use-role";
import { toast } from "sonner";
import { X, UploadCloud, Loader2, ImageIcon, Info, FileText, AlertTriangle } from "lucide-react";
import { z } from "zod";
import { SupportBanner } from "@/components/site/SupportBanner";
import { ListingAllowanceCard } from "@/components/dashboard/ListingAllowanceCard";
import { startListing, startMessage } from "@/lib/listing-plan";
import { PROFILE_COMPLETENESS_COLUMNS, missingProfileFields } from "@/lib/profile-completeness";
import { ListingQualityCard } from "@/components/listings/ListingQualityCard";
import { ListingDetailsFields } from "@/components/listings/ListingDetailsFields";
import { LocationPicker } from "@/components/listings/LocationPicker";
import { cleanDetails, requiredDetails, type DetailKey, type ListingDetails } from "@/lib/listing-details";



export const Route = createFileRoute("/_authenticated/dashboard/new")({
  component: NewListing,
  head: () => ({ meta: [{ title: "Post a listing — Foxwood Properties" }] }),
});

import { CATEGORIES as CATS, ALL_TYPES, TYPE_GROUPS } from "@/lib/taxonomy";
import { KENYA_COUNTIES, KENYA_SUBLOCATIONS } from "@/lib/kenya-locations-data";
import { TownCombobox } from "@/components/site/TownCombobox";
const CATEGORIES = [...CATS];
const TYPES = ALL_TYPES;
const COUNTIES = KENYA_COUNTIES;


const schema = z.object({
  title: z.string().trim().min(6, "Title must be at least 6 characters").max(120, "Title too long"),
  description: z.string().trim().min(30, "Description must be at least 30 characters").max(4000),
  price: z.coerce.number().positive("Price must be greater than 0"),
  price_suffix: z.string().trim().max(20).optional(),
  category: z.enum(CATEGORIES as [string, ...string[]]),
  property_type: z.enum(TYPES as [string, ...string[]]),
  county: z.string().min(1),
  town: z.string().trim().min(2, "Town is required").max(80),
  area: z.string().trim().max(80).optional(),
  bedrooms: z.coerce.number().int().min(0).max(50),
  bathrooms: z.coerce.number().int().min(0).max(50),
  size: z.string().trim().max(60).optional(),
  features: z.string().max(500).optional(),
  amenities: z.string().max(500).optional(),
  contact_phone: z.string().trim().max(30).optional(),
  contact_whatsapp: z.string().trim().max(30).optional(),
  video_url: z.string().trim().max(500).optional(),
  tour_url: z.string().trim().max(500).optional(),
  lat: z.string().trim().optional(),
  lng: z.string().trim().optional(),
});

type Errors = Partial<Record<keyof z.infer<typeof schema> | "images" | "units", string>>;
type DocEntry = { name: string; url: string };

function NewListing() {
  const { user } = useAuth();
  // Admins run the site, so they skip the package payment and agent-profile steps.
  const { isAdmin, isAgent, loading: rolesLoading } = useRoles();
  const navigate = useNavigate();
  const [saving, setSaving] = useState<false | "draft" | "submit">(false);
  const [uploading, setUploading] = useState(0);
  const [images, setImages] = useState<string[]>([]);
  const [imageHashes, setImageHashes] = useState<{ url: string; hash: string }[]>([]);
  const [duplicateWarnings, setDuplicateWarnings] = useState<string[]>([]);
  const [docs, setDocs] = useState<DocEntry[]>([]);
  const [uploadingDocs, setUploadingDocs] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [details, setDetails] = useState<ListingDetails>({});
  const [missingDetails, setMissingDetails] = useState<DetailKey[]>([]);
  const [unitDraft, setUnitDraft] = useState<UnitDraft>({});
  const dropRef = useRef<HTMLLabelElement>(null);
  const [form, setForm] = useState({
    title: "", description: "", price: "", price_suffix: "",
    category: "For Sale", property_type: "Houses",
    county: "Nairobi", town: "", area: "",
    bedrooms: "0", bathrooms: "0", size: "",
    features: "", amenities: "",
    contact_phone: "", contact_whatsapp: "",
    video_url: "", tour_url: "", lat: "", lng: "",
  });
  const [profileComplete, setProfileComplete] = useState<boolean | null>(null);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  // Listings without their own number show the owner's profile number to visitors.
  const [profileContact, setProfileContact] = useState<{ phone: string; whatsapp: string }>({ phone: "", whatsapp: "" });

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: prof } = await supabase
        .rpc("my_profile")
        .select(`tier, tier_expires_at, listing_quota, whatsapp, ${PROFILE_COMPLETENESS_COLUMNS}`)
        .maybeSingle();
      const phone = (prof as any)?.phone ?? "";
      setProfileContact({ phone, whatsapp: (prof as any)?.whatsapp || phone });
      const missing = missingProfileFields(prof as any);
      setMissingFields(missing);
      // Trust the stored flag when set; otherwise fall back to the same rules
      // the database uses so a freshly-filled profile isn't blocked by a stale row.
      setProfileComplete(!!(prof as any)?.profile_completed_at || missing.length === 0);
    })();
  }, [user]);



  // Airbnbs, hotels and holiday homes are priced by size instead of with one price.
  const withUnits = usesUnits(form.property_type, form.category);
  const units = withUnits ? unitsFromDraft(unitDraft, form.property_type) : [];

  function changeType(type: string) {
    // Places to stay are nearly always for rent by the night. Both can still be changed.
    setForm((f) => ({
      ...f, property_type: type,
      ...(isStay(type) && !isStay(f.property_type) ? { category: "For Rent", price_suffix: f.price_suffix || "/night" } : {}),
      ...(!isStay(type) && isStay(f.property_type) && f.price_suffix === "/night" ? { price_suffix: "" } : {}),
    }));
  }

  function upd<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k as keyof Errors]) setErrors((e) => ({ ...e, [k]: undefined }));
  }

  const uploadFiles = useCallback(async (files: File[]) => {
    if (!user) return;
    const valid = files.filter((f) => {
      if (!f.type.startsWith("image/")) { toast.error(`${f.name} is not an image`); return false; }
      if (f.size > 8 * 1024 * 1024) { toast.error(`${f.name} exceeds 8 MB`); return false; }
      return true;
    });
    if (!valid.length) return;
    setUploading((n) => n + valid.length);
    for (const file of valid) {
      try {
        // Hash the file for duplicate detection
        let hash = "";
        try {
          const buf = await file.arrayBuffer();
          const digest = await crypto.subtle.digest("SHA-256", buf);
          hash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
          if (imageHashes.some((h) => h.hash === hash)) {
            toast.error(`${file.name} is already added to this listing`);
            setUploading((n) => n - 1);
            continue;
          }
          const { data: usedElsewhere } = await supabase.rpc("image_hash_used_elsewhere", {
            _hash: hash,
          });
          if (usedElsewhere) {
            setDuplicateWarnings((w) => [...w, `${file.name} matches a photo already used on another listing.`]);
            toast.warning(`Duplicate photo detected — ${file.name} is used elsewhere on Foxwood`);
          }

        } catch { /* hashing best-effort */ }

        const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${file.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
        const { error } = await supabase.storage.from("property-images").upload(path, file);
        if (error) throw error;
        const { data: pub } = supabase.storage.from("property-images").getPublicUrl(path);
        let url = pub?.publicUrl;
        try {
          const head = await fetch(url, { method: "HEAD" });
          if (!head.ok) throw new Error("not public");
        } catch {
          const { data: signed } = await supabase.storage
            .from("property-images")
            .createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
          if (signed?.signedUrl) url = signed.signedUrl;
        }
        if (url) {
          setImages((s) => [...s, url!]);
          if (hash) setImageHashes((s) => [...s, { url: url!, hash }]);
        }
      } catch (err: any) {
        toast.error(err?.message ?? `Failed to upload ${file.name}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }, [user, imageHashes]);

  function onDrop(e: React.DragEvent) {
    e.preventDefault(); setDragOver(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length) uploadFiles(files);
  }

  async function uploadDocs(files: File[]) {
    if (!user) return;
    const valid = files.filter((f) => {
      if (f.size > 20 * 1024 * 1024) { toast.error(`${f.name} exceeds 20 MB`); return false; }
      return true;
    });
    if (!valid.length) return;
    setUploadingDocs((n) => n + valid.length);
    for (const file of valid) {
      try {
        const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${file.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
        const { error } = await supabase.storage.from("property-docs").upload(path, file);
        if (error) throw error;
        const { data: signed } = await supabase.storage.from("property-docs").createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
        if (signed?.signedUrl) setDocs((d) => [...d, { name: file.name, url: signed.signedUrl }]);
      } catch (err: any) {
        toast.error(err?.message ?? `Failed to upload ${file.name}`);
      } finally {
        setUploadingDocs((n) => n - 1);
      }
    }
  }


  async function save(mode: "draft" | "submit", e?: React.FormEvent) {
    e?.preventDefault();
    if (!user) return;
    const badUnits = withUnits ? unitError(units) : undefined;
    const priced = units.filter((u) => u.price > 0);
    const parsed = schema.safeParse(withUnits
      ? { ...form, price: priced.length ? lowestPrice(priced) : 1, bedrooms: mostBeds(units), price_suffix: form.price_suffix || "/night" }
      : form);
    const newErrors: Errors = {};
    if (mode === "submit") {
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const key = issue.path[0] as keyof Errors;
          if (!newErrors[key]) newErrors[key] = issue.message;
        }
      }
      // Areas not in our list are allowed: use our spelling when it matches, otherwise keep what was typed.
      if (form.county && form.town) {
        const typed = form.town.trim().replace(/\s+/g, " ");
        const known = (KENYA_SUBLOCATIONS[form.county] ?? []).find((t) => t.toLowerCase() === typed.toLowerCase());
        const town = known ?? typed.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
        if (town !== form.town) { form.town = town; setForm((f) => ({ ...f, town })); }
      }
      if (needsBedrooms(form.property_type, form.bedrooms)) {
        const found = bedroomsInTitle(form.title);
        newErrors.bedrooms = `Enter the number of bedrooms${found ? `. Your title says ${found}` : ""}`;
      }
      if (badUnits) newErrors.units = badUnits;
      if (images.length === 0) newErrors.images = "Please add at least one photo";
    } else {
      // draft: require only a title
      if (!form.title || form.title.trim().length < 3) newErrors.title = "Give your draft a short title (3+ chars)";
    }
    const missing = mode === "submit" ? requiredDetails(form.category, form.property_type).filter((k) => !details[k]) : [];
    setMissingDetails(missing);
    if (Object.keys(newErrors).length || missing.length) {
      setErrors(newErrors);
      toast.error("Please fix the highlighted fields");
      // Wait for the messages to appear before scrolling to the first one.
      setTimeout(() => document.querySelector('[data-error="true"]')?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
      return;
    }
    setSaving(mode);
    try {
      const v = (parsed.success ? parsed.data : (form as any));
      const price = withUnits ? (priced.length ? lowestPrice(priced) : 0) : Number(v.price) || 0;
      const latNum = form.lat ? Number(form.lat) : null;
      const lngNum = form.lng ? Number(form.lng) : null;
      const { data: inserted, error } = await supabase.from("properties").insert({
        owner_id: user.id,
        title: v.title,
        description: v.description || "",
        price,
        price_suffix: v.price_suffix || null,
        category: v.category,
        property_type: v.property_type,
        county: v.county,
        town: v.town || "",
        area: v.area || null,
        bedrooms: withUnits ? mostBeds(units) : Number(v.bedrooms) || 0,
        bathrooms: Number(v.bathrooms) || 0,
        size: v.size || null,
        images,
        features: (v.features ?? "").split(",").map((s: string) => s.trim()).filter(Boolean),
        amenities: (v.amenities ?? "").split(",").map((s: string) => s.trim()).filter(Boolean),
        contact_phone: v.contact_phone || null,
        contact_whatsapp: v.contact_whatsapp || null,
        video_url: form.video_url || null,
        tour_url: form.tour_url || null,
        documents: docs,
        details: { ...cleanDetails(details), ...(priced.length ? { units: priced } : {}) } as any,
        lat: latNum,
        lng: lngNum,
        status: mode === "draft" ? "draft" : isAdmin ? "pending" : "pending_payment",
      }).select("id").single();
      if (error) throw error;
      if (inserted?.id && imageHashes.length) {
        await supabase.from("property_image_hashes").insert(
          imageHashes.map((h) => ({
            property_id: inserted.id, owner_id: user.id,
            image_hash: h.hash, image_url: h.url,
          }))
        );
      }
      if (mode === "draft") {
        toast.success("Draft saved");
        navigate({ to: "/dashboard" });
      } else if (isAdmin) {
        toast.success("Listing submitted. Approve it here to put it on the website.");
        navigate({ to: "/admin" });
      } else {
        // A free listing or the monthly plan sends it straight for approval; otherwise the owner chooses how to pay.
        const result = await startListing(inserted!.id);
        if (result === "needs_payment") {
          toast.info("Listing saved. Choose how to pay for it.");
          navigate({ to: "/dashboard/pay/$id", params: { id: inserted!.id } });
        } else {
          toast.success(startMessage(result));
          navigate({ to: "/dashboard" });
        }


      }
    } catch (err: any) {
      toast.error(err.message ?? "Failed to save");
    } finally {
      setSaving(false);
    }
  }


  const input = "w-full rounded-lg border border-border bg-field px-4 py-2.5 text-sm outline-none focus:border-primary transition-colors";
  const label = "text-xs font-semibold text-foreground/80";
  const errCls = (k: keyof Errors) => errors[k] ? "border-destructive focus:border-destructive" : "";
  const errText = (k: keyof Errors) => errors[k] ? <div data-error="true" className="mt-1 text-xs text-destructive">{errors[k]}</div> : null;

  // Customers switch to an Agent / Company account before adding a property.
  if (!rolesLoading && !isAdmin && !isAgent) return <Navigate to="/dashboard/become-agent" replace />;

  return (
    <div className="container-page py-10 max-w-3xl">
      <h1 className="text-3xl font-bold">Post a listing</h1>
      <p className="text-sm text-muted-foreground mt-1">Fill in the details below. Your listing will be reviewed by an admin before going live.</p>

      <div className="mt-4 flex items-start gap-2 rounded-xl border border-primary/20 bg-primary-soft/40 p-3 text-xs text-primary">
        <Info className="h-4 w-4 mt-0.5 shrink-0" />
        <span>Add clear, high-quality photos to help your listing stand out. You can drag & drop multiple images at once.</span>
      </div>

      <div className="mt-4">
        <SupportBanner context="dashboard" whatsappMessage="Hello Foxwood Properties, I need help posting a listing." />
      </div>

      {!rolesLoading && !isAdmin && profileComplete === false && (
        <div className="mt-4 rounded-2xl border border-secondary/40 bg-secondary/10 p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-secondary mt-0.5 shrink-0" />
          <div className="flex-1">
            <div className="font-semibold text-secondary">Complete your public agent profile first</div>
            <p className="text-sm text-foreground/80 mt-1">
              Your account is active — we just need a few public profile details so buyers can see who they're dealing with.
            </p>
            {missingFields.length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-sm text-foreground/80 space-y-0.5">
                {missingFields.map((f) => <li key={f}>{f}</li>)}
              </ul>
            )}
            <Link to="/dashboard/profile" className="btn-primary btn-primary-hover text-sm mt-3 inline-flex">Complete profile</Link>

          </div>
        </div>
      )}

      {!isAdmin && <div className="mt-4"><ListingAllowanceCard /></div>}

      <form onSubmit={(e) => save("submit", e)} className="mt-8 space-y-6" noValidate>
        <div>
          <label className={label}>Title *</label>
          <input value={form.title} onChange={(e) => upd("title", e.target.value)} className={`${input} ${errCls("title")}`} placeholder="Modern 3BR Apartment in Westlands" />
          {errText("title")}
        </div>

        <div>
          <label className={label}>Description *</label>
          <textarea value={form.description} onChange={(e) => upd("description", e.target.value)} className={`${input} min-h-32 ${errCls("description")}`} placeholder="Describe the property, its layout, neighbourhood, and standout features..." />
          {errText("description")}
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div>
            <label className={label}>Category *</label>
            <select value={form.category} onChange={(e) => upd("category", e.target.value)} className={input}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className={label}>Type *</label>
            <select value={form.property_type} onChange={(e) => changeType(e.target.value)} className={input}>
              {TYPE_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.items.map((t) => <option key={t}>{t}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label className={label}>County *</label>
            <select value={form.county} onChange={(e) => upd("county", e.target.value)} className={input}>
              {COUNTIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div>
            <label className={label}>Town / Area *</label>
            <TownCombobox
              county={form.county}
              value={form.town}
              onChange={(v) => upd("town", v)}
              placeholder="Start typing an area..."
              error={errors.town}
            />
          </div>

          <div>
            <label className={label}>Area / Estate</label>
            <input value={form.area} onChange={(e) => upd("area", e.target.value)} className={input} placeholder="Acacia" />
          </div>
          <div>
            <label className={label}>Size</label>
            <input value={form.size} onChange={(e) => upd("size", e.target.value)} className={input} placeholder="1,200 sq ft or 1/4 Acre" />
          </div>
        </div>

        {withUnits && (
          <UnitPrices type={form.property_type} value={unitDraft} error={errors.units}
            onChange={(v) => { setUnitDraft(v); setErrors((e) => ({ ...e, units: undefined })); }}
            period={form.price_suffix || "/night"} onPeriod={(v) => upd("price_suffix", v)} />
        )}

        <div className="grid md:grid-cols-4 gap-4">
          {!withUnits && <>
          <div>
            <label className={label}>Price (KSh) *</label>
            <input type="number" min="0" value={form.price} onChange={(e) => upd("price", e.target.value)} className={`${input} ${errCls("price")}`} />
            {errText("price")}
          </div>
          <div>
            <label className={label}>Price suffix</label>
            <input value={form.price_suffix} onChange={(e) => upd("price_suffix", e.target.value)} className={input} placeholder="/mo, /night" />
          </div>
          <div>
            <label className={label}>Bedrooms</label>
            <input type="number" min="0" value={form.bedrooms} onChange={(e) => upd("bedrooms", e.target.value)} className={`${input} ${errCls("bedrooms")}`} />
            {errText("bedrooms")}
          </div>
          </>}
          <div>
            <label className={label}>Bathrooms</label>
            <input type="number" min="0" value={form.bathrooms} onChange={(e) => upd("bathrooms", e.target.value)} className={input} />
          </div>
        </div>

        <ListingDetailsFields category={form.category} type={form.property_type} value={details} onChange={setDetails} missing={missingDetails} />

        <LocationPicker lat={form.lat} lng={form.lng} town={form.town} county={form.county}
          onChange={(lat, lng) => setForm((f) => ({ ...f, lat, lng }))} />

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className={label}>Features (comma-separated)</label>
            <input value={form.features} onChange={(e) => upd("features", e.target.value)} className={input} placeholder="Parking, CCTV, Garden" />
          </div>
          <div>
            <label className={label}>Amenities (comma-separated)</label>
            <input value={form.amenities} onChange={(e) => upd("amenities", e.target.value)} className={input} placeholder="Wi-Fi, Water, Security" />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className={label}>Contact phone</label>
            <input value={form.contact_phone} onChange={(e) => upd("contact_phone", e.target.value)} className={input} placeholder="+254 700 000 000" />
            {profileContact.phone && !form.contact_phone && <p className="mt-1 text-xs text-muted-foreground">Leave empty to show {profileContact.phone}</p>}
          </div>
          <div>
            <label className={label}>WhatsApp number</label>
            <input value={form.contact_whatsapp} onChange={(e) => upd("contact_whatsapp", e.target.value)} className={input} placeholder="+254 700 000 000" />
            {profileContact.whatsapp && !form.contact_whatsapp && <p className="mt-1 text-xs text-muted-foreground">Leave empty to show {profileContact.whatsapp}</p>}
          </div>
        </div>

        <div>
          <label className={label}>Photos *</label>
          <label
            ref={dropRef}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={`mt-2 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-8 cursor-pointer text-center transition-colors ${dragOver ? "border-primary bg-primary-soft/50" : "border-border hover:bg-muted/50"} ${errors.images ? "border-destructive" : ""}`}
          >
            <input type="file" accept="image/*" multiple className="hidden"
              onChange={(e) => { const files = Array.from(e.target.files ?? []); if (files.length) uploadFiles(files); e.target.value = ""; }} />
            <UploadCloud className="h-8 w-8 text-primary" />
            <div className="text-sm font-semibold">Drop images here or click to browse</div>
            <div className="text-xs text-muted-foreground">PNG, JPG, WebP up to 8 MB — you can select multiple</div>
          </label>
          {errors.images && <div data-error="true" className="mt-1 text-xs text-destructive">{errors.images}</div>}

          <PhotoGrid images={images} onChange={setImages} uploading={uploading} />
          <div className="mt-2 text-xs text-muted-foreground flex items-center gap-1"><ImageIcon className="h-3 w-3" /> The first photo becomes the cover image.</div>
          {duplicateWarnings.length > 0 && (
            <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
              <div className="font-semibold mb-1">Possible duplicate photos detected</div>
              <ul className="list-disc pl-5 space-y-0.5">
                {duplicateWarnings.slice(-5).map((w, i) => <li key={i}>{w}</li>)}
              </ul>
              <p className="mt-1">Reused photos hurt trust and may be flagged by our moderators.</p>
            </div>
          )}
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-3">
            <label className={label}>Video URL (YouTube, Vimeo, or MP4)</label>
            <input value={form.video_url} onChange={(e) => upd("video_url", e.target.value)} className={input} placeholder="https://youtu.be/..." />
          </div>
          <div className="md:col-span-3">
            <label className={label}>360° virtual tour URL (Matterport, Kuula, or YouTube 360)</label>
            <input value={form.tour_url} onChange={(e) => upd("tour_url", e.target.value)} className={input} placeholder="https://my.matterport.com/show/?m=..." />
            <p className="mt-1 text-xs text-muted-foreground">Buyers spend up to 3× longer on listings with a 360° tour.</p>
          </div>
        </div>

        <div>
          <label className={label}>Documents visitors can open (floor plans, survey map, brochure)</label>
          <p className="mt-1 text-xs text-secondary">Anyone can open these. Do not add a title deed, ID card or KRA PIN here.</p>
          <label className="mt-2 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border p-6 cursor-pointer text-center hover:bg-muted/50">
            <input type="file" multiple accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" className="hidden"
              onChange={(e) => { const files = Array.from(e.target.files ?? []); if (files.length) uploadDocs(files); e.target.value = ""; }} />
            <FileText className="h-6 w-6 text-primary" />
            <div className="text-sm font-semibold">Attach documents</div>
            <div className="text-xs text-muted-foreground">Up to 20 MB each</div>
          </label>
          {(docs.length > 0 || uploadingDocs > 0) && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {docs.map((d, i) => (
                <div key={i} className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm">
                  <FileText className="h-4 w-4 text-primary shrink-0" />
                  <span className="flex-1 truncate">{d.name}</span>
                  <button type="button" onClick={() => setDocs(docs.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-destructive"><X className="h-4 w-4" /></button>
                </div>
              ))}
              {Array.from({ length: uploadingDocs }).map((_, i) => (
                <div key={`ud-${i}`} className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Uploading…
                </div>
              ))}
            </div>
          )}
        </div>

        <ListingQualityCard
          input={{
            title: form.title,
            description: form.description,
            price: withUnits ? (units[0]?.price ?? 0) : form.price,
            images,
            amenities: form.amenities,
            features: form.features,
            bedrooms: withUnits ? units.length : form.bedrooms,
            bathrooms: form.bathrooms,
            size: form.size,
            county: form.county,
            town: form.town,
            area: form.area,
            lat: form.lat,
            lng: form.lng,
            video_url: form.video_url,
            tour_url: form.tour_url,
            documents: docs,
          }}
        />

        <div className="pt-4 border-t border-border flex flex-wrap justify-end gap-2">

          <button type="button" onClick={() => navigate({ to: "/dashboard" })} className="btn-ghost">Cancel</button>
          <button type="button" disabled={!!saving || uploading > 0} onClick={() => save("draft")} className="btn-ghost border border-border">
            {saving === "draft" ? "Saving draft…" : "Save as draft"}
          </button>
          <button type="submit" disabled={!!saving || uploading > 0 || rolesLoading} className="btn-primary btn-primary-hover">
            {saving === "submit" ? "Submitting..." : uploading > 0 ? "Uploading photos..." : "Submit for review"}
          </button>
        </div>
      </form>
    </div>
  );
}
