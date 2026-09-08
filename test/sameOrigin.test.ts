import { describe, it, expect, vi, afterEach } from "vitest";
import { isSameOriginRequest } from "../src/lib/sameOrigin";

describe("same-origin check", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("accepts a matching Origin host", () => {
    const req = new Request("http://localhost/api/contact", {
      headers: { origin: "http://localhost:3000", host: "localhost:3000" },
    });
    expect(isSameOriginRequest(req)).toBe(true);
  });

  it("rejects a cross-origin request", () => {
    const req = new Request("http://localhost/api/contact", {
      headers: { origin: "https://evil.example", host: "localhost:3000" },
    });
    expect(isSameOriginRequest(req)).toBe(false);
  });

  it("rejects production requests with no Origin, Referer, or Fetch-Site", () => {
    vi.stubEnv("NODE_ENV", "production");
    const req = new Request("http://localhost/api/contact", {
      headers: { host: "localhost:3000" },
    });
    expect(isSameOriginRequest(req)).toBe(false);
  });
});
