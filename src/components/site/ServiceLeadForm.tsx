import { useState } from "react";
import { z } from "zod";
import { MessageCircle } from "lucide-react";
import { trackSupportClick, whatsappUrl } from "@/lib/support";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(80),
  email: z.string().trim().email("Enter a valid email").or(z.literal("")),
  phone: z.string().trim().min(7, "Enter a valid phone").max(30),
  message: z.string().trim().min(10, "Tell us a bit more").max(1500),
});

export function ServiceLeadForm({ service }: { service: string }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  // Set after submit: the WhatsApp link holding the visitor's request.
  const [waHref, setWaHref] = useState<string | null>(null);

  function upd<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  }

  // Requests go to Foxwood on WhatsApp; the visitor presses send there.
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const errs: Partial<Record<keyof typeof form, string>> = {};
      for (const i of parsed.error.issues) errs[i.path[0] as keyof typeof form] ??= i.message;
      setErrors(errs);
      return;
    }
    const d = parsed.data;
    const href = whatsappUrl(
      [
        "Hello Foxwood Properties,",
        "",
        `Service: ${service}`,
        "",
        d.message,
        "",
        `Name: ${d.name}`,
        `Phone: ${d.phone}`,
        ...(d.email ? [`Email: ${d.email}`] : []),
      ].join("\n"),
    );
    setWaHref(href);
    trackSupportClick("whatsapp", "generic");
    window.open(href, "_blank", "noopener,noreferrer");
  }

  const input = "w-full rounded-lg border border-border bg-field px-4 py-2.5 text-sm outline-none focus:border-primary transition-colors";
  const err = (k: keyof typeof form) => errors[k] && <p className="mt-1 text-xs text-destructive">{errors[k]}</p>;

  return (
    <form onSubmit={submit} className="rounded-2xl border border-border bg-card p-6 shadow-soft space-y-4" noValidate>
      <div>
        <h3 className="text-lg font-bold">Request {service.toLowerCase()}</h3>
        <p className="text-xs text-muted-foreground mt-1">Fill in your details. Your request opens in WhatsApp, ready to send.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="text-xs font-semibold">Full name</label>
          <input value={form.name} onChange={(e) => upd("name", e.target.value)} className={input} placeholder="Jane Wanjiru" aria-label="Full name" />
          {err("name")}
        </div>
        <div>
          <label className="text-xs font-semibold">Phone</label>
          <input value={form.phone} onChange={(e) => upd("phone", e.target.value)} className={input} placeholder="+254 700 000 000" aria-label="Phone" />
          {err("phone")}
        </div>
      </div>
      <div>
        <label className="text-xs font-semibold">Email (optional)</label>
        <input value={form.email} onChange={(e) => upd("email", e.target.value)} className={input} placeholder="you@example.com" aria-label="Email (optional)" />
        {err("email")}
      </div>
      <div>
        <label className="text-xs font-semibold">How can we help?</label>
        <textarea aria-label="How can we help?" value={form.message} onChange={(e) => upd("message", e.target.value)} className={`${input} min-h-28`} placeholder={`Tell us what you need for ${service.toLowerCase()}...`} />
        {err("message")}
      </div>
      <button className="btn-primary btn-primary-hover w-full">
        <MessageCircle className="h-4 w-4" /> Send on WhatsApp
      </button>
      {waHref && (
        <p className="text-sm text-primary" role="status">
          Your request is ready. Press send in WhatsApp so it reaches us. If WhatsApp did not open,{" "}
          <a href={waHref} target="_blank" rel="noopener noreferrer" className="font-semibold underline">open it here</a>.
        </p>
      )}
    </form>
  );
}
