
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin/",
        "/dashboard/",
        "/profile/",
        "/settings/",
        "/meetings/",
        "/api/",
      ],
    },
    sitemap: "https://pulse-two-omega-23.vercel.app/sitemap.xml",
  };
}
