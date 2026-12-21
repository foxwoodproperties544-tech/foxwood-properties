import { BadgeCheck, ShieldCheck } from "lucide-react";

/** Small tick shown after the name of an agent or company that Foxwood staff have verified. */
export function VerifiedTick({ label = "Verified", what = "agent", showLabel = true, className = "" }: { label?: string; what?: "agent" | "company"; showLabel?: boolean; className?: string }) {
  const title = what === "company" ? "Foxwood checked this company's papers" : "Foxwood checked this agent's identity and papers";
  return (
    <span title={title} aria-label={`${label}: ${title}`} className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary align-middle ${className}`}>
      <BadgeCheck className="h-3.5 w-3.5" />{showLabel && label}
    </span>
  );
}

type Size = "sm" | "md";

export function VerifiedBadge({ size = "sm", label = "Verified", className = "" }: { size?: Size; label?: string; className?: string }) {
  const s = size === "sm" ? "text-[10px] px-2 py-0.5" : "text-xs px-2.5 py-1";
  return (
    <span
      title="Identity & documents reviewed by Foxwood"
      className={`inline-flex items-center gap-1 rounded-full bg-primary text-primary-foreground font-semibold ${s} ${className}`}
    >
      <ShieldCheck className="h-3 w-3" /> {label}
    </span>
  );
}

export function KycStatusPill({ status }: { status: "none" | "pending" | "approved" | "rejected" | null | undefined }) {
  if (!status || status === "none") return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted text-muted-foreground text-[11px] px-2 py-0.5 font-medium">Not verified</span>
  );
  if (status === "pending") return (
    <span className="inline-flex items-center gap-1 rounded-full bg-secondary/15 text-secondary text-[11px] px-2 py-0.5 font-semibold">KYC pending</span>
  );
  if (status === "rejected") return (
    <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 text-destructive text-[11px] px-2 py-0.5 font-semibold">KYC rejected</span>
  );
  return <VerifiedBadge label="KYC verified" />;
}
