import type { MetadataRoute } from "next";
import { LOCALES, lp } from "@/i18n/config";
import { articlePath, listArticles } from "@/lib/articles";
import { listRoutePages, routePath } from "@/lib/routes";
import { getBookingData } from "@/lib/site";

// Thêm, tắt tuyến và đăng bài gọi revalidateSite(); mốc này chỉ để phòng hờ.
export const revalidate = 3600;

/** Trang khách cho Google, kèm bản tiếng Anh của từng trang. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes = listRoutePages(await getBookingData()).map(routePath);
  const articles = await listArticles();
  const paths = ["/", "/thue-xe", ...routes, "/chuyen-xe", "/chinh-sach"];
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const url = (lang: (typeof LOCALES)[number], path: string) => `${base}${lp(lang, path)}`;
  const pages = paths.flatMap((path) =>
    LOCALES.map((lang) => ({
      url: url(lang, path),
      changeFrequency: path === "/chinh-sach" ? ("monthly" as const) : ("daily" as const),
      priority: path === "/" ? 1 : path.startsWith("/thue-xe") ? 0.8 : 0.6,
      alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, url(l, path)])) },
    })),
  );
  // Cẩm nang chỉ có tiếng Việt.
  const guides = articles.map((a) => ({ url: url("vi", articlePath(a)), lastModified: a.updatedAt, changeFrequency: "monthly" as const, priority: 0.7 }));
  return [...pages, ...(guides.length ? [{ url: url("vi", "/cam-nang"), changeFrequency: "weekly" as const, priority: 0.7 }] : []), ...guides];
}
