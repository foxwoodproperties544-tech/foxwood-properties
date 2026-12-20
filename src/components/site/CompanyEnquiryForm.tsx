import { useState } from "react";
import { z } from "zod";
import { MessageCircle } from "lucide-react";
import { whatsappUrl } from "@/lib/support";
import { trackCompanyClick } from "@/lib/company-clicks";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(80),
  phone: z.string().trim().min(7, "Enter a valid phone number").max(30),
  email: z.string().trim().email("Enter a valid email").or(z.literal("")),
  date: z.string().max(10),
  message: z.string().trim().min(10, "Tell us a bit more").max(1500),
});
type Form = z.infer<typeof schema>;

/** Enquiry about one company. It goes to Foxwood on WhatsApp, and Foxwood contacts the company. */
export function CompanyEnquiryForm({ company }: { company: string }) {
  const [form, setForm] = useState<Form>({ name: "", phone: "", email: "", date: "", message: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [waHref, setWaHref] = useState<string | null>(null);

  function upd(k: keyof Form, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const errs: Partial<Record<keyof Form, string>> = {};
      for (const i of parsed.error.issues) errs[i.path[0] as keyof Form] ??= i.message;
      setErrors(errs);
      return;
    }
    const d = parsed.data;
    const href = whatsappUrl([
      "Hello Foxwood Properties,", "",
      `I have an enquiry for: ${company}`, "",
      d.message, "",
      `Name: ${d.name}`, `Phone: ${d.phone}`,
      ...(d.email ? [`Email: ${d.email}`] : []),
      ...(d.date ? [`Preferred date: ${d.date}`] : []),
    ].join("\n"));
    setWaHref(href);
    trackCompanyClick(company, "enquiry");
    window.open(href, "_blank", "noopener,noreferrer");
  }

  const input = "mt-1 w-full rounded-lg border border-border bg-field px-3 py-2.5 text-sm outline-none focus:border-primary";
  const field = (k: "name" | "phone" | "email" | "date", label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div>
      <label htmlFor={`enq-${k}`} className="text-xs font-semibold">{label}</label>
      <input id={`enq-${k}`} value={form[k]} onChange={(e) => upd(k, e.target.value)} className={input} {...props} />
      {errors[k] && <p className="mt-1 text-xs text-destructive">{errors[k]}</p>}
    </div>
  );

  return (
    <form id="enquire" onSubmit={submit} noValidate className="scroll-mt-32 space-y-3 rounded-2xl border border-t-4 border-border border-t-primary bg-card p-5">
      <div>
        <h2 className="text-lg font-bold">Send an enquiry</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Your message opens in WhatsApp, ready to send to Foxwood Properties. We will contact {company} for you.
        </p>
      </div>
      {field("name", "Full name", { autoComplete: "name", placeholder: "Your full name" })}
      {field("phone", "Phone number", { type: "tel", autoComplete: "tel", placeholder: "+254 700 000 000" })}
      {field("email", "Email (optional)", { type: "email", autoComplete: "email", placeholder: "you@example.com" })}
      {field("date", "Preferred date (optional)", { type: "date" })}
      <div>
        <label htmlFor="enq-message" className="text-xs font-semibold">How can we help?</label>
        <textarea id="enq-message" value={form.message} onChange={(e) => upd("message", e.target.value)} className={`${input} min-h-28`} placeholder="What are you looking for, where, and your budget" />
        {errors.message && <p className="mt-1 text-xs text-destructive">{errors.message}</p>}
      </div>
      <button className="btn-primary btn-primary-hover w-full"><MessageCircle className="h-4 w-4" /> Send enquiry</button>
      {waHref && (
        <p role="status" className="text-sm text-primary">
          Press send in WhatsApp so it reaches us. If WhatsApp did not open,{" "}
          <a href={waHref} target="_blank" rel="noopener noreferrer" className="font-semibold underline">open it here</a>.
        </p>
      )}
    </form>
  );
}
