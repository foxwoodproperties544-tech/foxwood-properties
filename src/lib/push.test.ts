import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { deviceName, keyBytes } from "./push";
describe("push", () => {
  it("names the device", () => {
    expect(deviceName("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36")).toBe("Android phone, Chrome");
    expect(deviceName("Mozilla/5.0 (Windows NT 10.0; Win64) Chrome/130.0 Safari/537.36 Edg/130.0")).toBe("Windows computer, Edge");
    expect(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1")).toBe("iPhone, Safari");
  });
  it("reads a web key", () => expect([...keyBytes("_-8B")]).toEqual([255, 239, 1]));
});
