import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const entries: Array<{ path: string; priority: number }> = [
    { path: "", priority: 1 },
    { path: "/contact", priority: 0.8 },
    { path: "/portfolio", priority: 0.8 },
    { path: "/en", priority: 1 },
    { path: "/en/contact", priority: 0.8 },
    { path: "/en/portfolio", priority: 0.8 },
  ];

  return entries.map(({ path, priority }) => ({
    url: `${base}${path || "/"}`,
    changeFrequency: "weekly",
    priority,
  }));
}
