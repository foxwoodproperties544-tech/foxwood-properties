import { describe, expect, it } from "vitest";
import { liveUntil } from "./blog-live";
const now = new Date("2026-12-24T10:00:00Z");
const base = { package_id: "p", status: "pending_review", published_at: null, submitted_at: "2026-12-20T10:00:00Z", expires_at: "2027-01-19T10:00:00Z" };
describe("how long a blog post stays live", () => {
  it("starts paid days when it is published", () => expect(liveUntil(base, 30, now)).toBe("2027-01-23T10:00:00.000Z"));
  it("keeps the end date when a live post is saved or shown again", () => {
    expect(liveUntil({ ...base, status: "published", published_at: "2026-12-21T10:00:00Z" }, 30, now)).toBe(base.expires_at);
    expect(liveUntil({ ...base, status: "draft", published_at: "2026-12-21T10:00:00Z" }, 30, now)).toBe(base.expires_at);
  });
  it("gives full days after paying again", () => expect(liveUntil({ ...base, published_at: "2026-11-01T10:00:00Z" }, 30, now)).toBe("2027-01-23T10:00:00.000Z"));
  it("never ends without a package", () => expect(liveUntil({ ...base, package_id: null }, 30, now)).toBeNull());
});
