import { describe, expect, it, vi } from "vitest";
import { generateOtp, OTP_VALIDITY_MS, verifyOtp } from "./otp";

describe("client OTP", () => {
  it("generates a six-digit OTP", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    expect(generateOtp()).toBe("100000");
    vi.restoreAllMocks();
  });

  it("accepts the matching OTP", () => {
    expect(verifyOtp("123456", "123456", 1_000, 2_000)).toBe("valid");
  });

  it("rejects an incorrect OTP", () => {
    expect(verifyOtp("654321", "123456", 1_000, 2_000)).toBe("invalid");
  });

  it("rejects an expired OTP", () => {
    expect(verifyOtp("123456", "123456", 1_000, 1_000 + OTP_VALIDITY_MS + 1)).toBe("expired");
  });
});
