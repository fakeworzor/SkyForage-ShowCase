import { describe, it, expect } from "vitest";
import { classifyFailure, responseDiagnostics, runtimeSnapshot } from "./diagnostics";

const res = (status: number, headers: Record<string, string> = {}) =>
  new Response(null, { status, headers });

describe("classifyFailure", () => {
  it("names a Cloudflare bot challenge rather than calling it a key problem", () => {
    // The production failure: api.hypixel.net's WAF challenges our Worker.
    // 403 alone is ambiguous — cf-mitigated is what makes it unambiguous.
    expect(
      classifyFailure(res(403, { "cf-mitigated": "challenge" }), "<html>Just a moment...</html>"),
    ).toBe("challenged");
  });

  it("detects a challenge from the body even without the header", () => {
    expect(classifyFailure(res(403), "<title>Just a moment...</title>")).toBe("challenged");
    expect(classifyFailure(res(503), "cf-browser-verification")).toBe("challenged");
  });

  it("keeps a plain 403 distinct from a challenge", () => {
    // Hypixel rejecting the key must NOT be reported as edge filtering.
    expect(classifyFailure(res(403), '{"success":false,"cause":"Invalid API key"}')).toBe(
      "forbidden",
    );
  });

  it("classifies rate limits and server errors", () => {
    expect(classifyFailure(res(429), "")).toBe("rate_limited");
    expect(classifyFailure(res(502), "")).toBe("server_error");
    expect(classifyFailure(res(404), "")).toBe("client_error");
  });
});

describe("responseDiagnostics", () => {
  it("keeps the headers that explain an edge rejection", () => {
    const r = res(403, { "cf-ray": "abc-BKK", "cf-mitigated": "challenge", server: "cloudflare" });
    expect(responseDiagnostics(r)).toEqual({
      "cf-ray": "abc-BKK",
      "cf-mitigated": "challenge",
      server: "cloudflare",
    });
  });
});

describe("runtimeSnapshot", () => {
  it("probes Buffer functionally, not via globalThis", () => {
    // Bundlers inject Buffer as a module binding, so a globalThis check reports
    // false where decoding actually works — a false alarm this must not raise.
    expect(runtimeSnapshot().has_buffer).toBe(true);
  });

  it("never includes the API key itself", () => {
    const snap = JSON.stringify(runtimeSnapshot());
    expect(snap).not.toContain(process.env.HYPIXEL_API_KEY ?? "__unset__");
    expect(Object.keys(runtimeSnapshot())).toContain("has_hypixel_key");
  });
});
