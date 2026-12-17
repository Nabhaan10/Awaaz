import { describe, expect, it } from "vitest";
import config from "../../vercel.json";

// The site calls "/api/..." on its own origin; Vercel forwards that to the API host, so the browser
// never makes a cross-origin request and CORS cannot break the site.
describe("vercel.json", () => {
  it("proxies /api to the backend over https", () => {
    const rule = (config.rewrites || []).find((r) => r.source === "/api/:path*");
    expect(rule).toBeTruthy();
    expect(rule.destination).toMatch(/^https:\/\/[^/]+\/api\/:path\*$/);
  });

  it("has no catch-all rewrite that could swallow /api or the assets", () => {
    for (const r of config.rewrites || []) expect(r.source).not.toBe("/(.*)");
  });

  it("keeps the security headers", () => {
    const all = config.headers.find((h) => h.source === "/(.*)").headers.map((h) => h.key);
    expect(all).toEqual(expect.arrayContaining(["X-Content-Type-Options", "X-Frame-Options"]));
  });
});
