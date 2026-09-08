import type { MetadataRoute } from "next";
import { getBasePath } from "../lib/basePath";

export default function robots(): MetadataRoute.Robots {
  const base = getBasePath();
  return {
    rules: {
      userAgent: "*",
      allow: `${base}/`,
      disallow: [`${base}/admin`, `${base}/admin/`, `${base}/setup`, `${base}/api/`],
    },
  };
}
