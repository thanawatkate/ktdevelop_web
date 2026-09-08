import { afterEach, describe, expect, it } from "vitest";
import { assetUrl, getBasePath, withBasePath } from "../src/lib/basePath";

const original = process.env.NEXT_PUBLIC_BASE_PATH;

describe("basePath helpers", () => {
  afterEach(() => {
    if (original === undefined) {
      delete process.env.NEXT_PUBLIC_BASE_PATH;
    } else {
      process.env.NEXT_PUBLIC_BASE_PATH = original;
    }
  });

  it("treats empty or slash as no base path", () => {
    delete process.env.NEXT_PUBLIC_BASE_PATH;
    expect(getBasePath()).toBe("");
    expect(withBasePath("/admin/login")).toBe("/admin/login");
    expect(assetUrl("/uploads/a.jpg")).toBe("/uploads/a.jpg");
  });

  it("prefixes subdirectory paths once", () => {
    process.env.NEXT_PUBLIC_BASE_PATH = "/webapp";
    expect(getBasePath()).toBe("/webapp");
    expect(withBasePath("/admin/login")).toBe("/webapp/admin/login");
    expect(withBasePath("/webapp/admin/login")).toBe("/webapp/admin/login");
    expect(withBasePath("/#home")).toBe("/webapp/#home");
    expect(withBasePath("/api/content?locale=th")).toBe("/webapp/api/content?locale=th");
    expect(assetUrl("/uploads/a.jpg")).toBe("/webapp/uploads/a.jpg");
    expect(assetUrl("https://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
  });
});
