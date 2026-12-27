import { describe, expect, it } from "vitest";
import { earnedBadges, responseRate, type AgentRecord } from "./agent-badges";

const base: AgentRecord = { completed_transactions: 0, total_leads: 2, responded_leads: 2, avg_response_hours: null, rating: null, reviews_count: 0, verified: true };
describe("agent badges", () => {
  it("gives a new verified agent only the verified badge", () => {
    expect(earnedBadges(base)).toEqual(["verified"]); expect(responseRate(base)).toBeNull();
  });
  it("needs five deals, verification and no bad rating for Top Performer", () => {
    expect(earnedBadges({ ...base, completed_transactions: 4 })).not.toContain("top");
    expect(earnedBadges({ ...base, completed_transactions: 5 })).toContain("top");
    expect(earnedBadges({ ...base, completed_transactions: 5, verified: false })).not.toContain("top");
    expect(earnedBadges({ ...base, completed_transactions: 9, rating: 3.2, reviews_count: 4 })).not.toContain("top");
  });
  it("needs five answered customers for Fast Responder and three reviews for Trusted Agent", () => {
    expect(earnedBadges({ ...base, avg_response_hours: 1 })).not.toContain("fast");
    expect(earnedBadges({ ...base, avg_response_hours: 1, total_leads: 6, responded_leads: 5 })).toContain("fast");
    expect(earnedBadges({ ...base, rating: 5, reviews_count: 2 })).not.toContain("trusted");
    expect(earnedBadges({ ...base, rating: 4.6, reviews_count: 3 })).toContain("trusted");
    expect(responseRate({ ...base, total_leads: 8, responded_leads: 6 })).toBe(75);
  });
});
