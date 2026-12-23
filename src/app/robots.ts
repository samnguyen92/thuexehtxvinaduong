import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    // Trang đơn của khách, trang tài xế và quản trị không dành cho công cụ tìm kiếm.
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/tai-xe", "/don/", "/en/don/", "/api/"] },
    sitemap: `${process.env.APP_URL ?? "http://localhost:3000"}/sitemap.xml`,
  };
}
