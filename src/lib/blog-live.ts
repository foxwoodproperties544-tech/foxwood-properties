type Dates = { package_id: string | null; status: string; published_at: string | null; submitted_at: string | null; expires_at: string | null };

/**
 * When a post that goes live now should end. Paid days start when Foxwood publishes the post, not when the
 * customer pays, so time spent waiting for review is never lost. Posts without a package stay up for good.
 */
export function liveUntil(p: Dates, days: number | null | undefined, now = new Date()): string | null {
  if (!p.package_id) return null;
  const left = !!p.expires_at && new Date(p.expires_at) > now;
  const paidAgain = !p.published_at || (!!p.submitted_at && new Date(p.submitted_at) > new Date(p.published_at));
  if (left && (p.status === "published" || !paidAgain)) return p.expires_at;
  return new Date(now.getTime() + (days ?? 30) * 86400_000).toISOString();
}
