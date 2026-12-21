import { describe, expect, it } from "vitest";
import { isMpesaCode, isTillPayment, paymentFor } from "./till";

describe("till payments", () => {
  it("accepts real-looking M-Pesa codes, with spaces or small letters", () => {
    expect(isMpesaCode("TLK4X7Y2Z1")).toBe(true);
    expect(isMpesaCode(" tlk4x7y2z1 ")).toBe(true);
  });
  it("refuses phone numbers, short codes and empty text", () => {
    for (const s of ["0712345678", "TLK4X7", "", "TLK4X7Y2Z12"]) expect(isMpesaCode(s)).toBe(false);
  });
  it("tells till payments from phone prompts", () => {
    expect(isTillPayment("till-1")).toBe(true);
    expect(isTillPayment("ws_CO_1")).toBe(false);
    expect(isTillPayment(null)).toBe(false);
  });
  it("names a payment", () => {
    expect(paymentFor({ purpose: "other", tier: "company_page" })).toBe("Monthly plan with company page, 1 month");
  });
});
