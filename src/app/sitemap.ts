import type { MetadataRoute } from "next";
import { LOCALES, lp } from "@/i18n/config";
import { articlePath, listArticles } from "@/lib/articles";
import { HUB_CODE, listRoutePages, routePath } from "@/lib/routes";
import { getBookingData } from "@/lib/site";
import { CAR_PHOTOS, HERO_PHOTO, placePhoto } from "@/lib/site-photos";
import { VEHICLE_PAGES } from "@/lib/vehicle-pages";

// Thêm, tắt tuyến và đăng bài gọi revalidateSite(); mốc này chỉ để phòng hờ.
export const revalidate = 3600;

/** Trang khách cho Google, kèm ảnh và bản tiếng Anh của từng trang. Trang quan trọng đứng trước. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes = listRoutePages(await getBookingData());
  const articles = await listArticles();
  const base = process.env.APP_URL ?? "http://localhost:3000";
  const url = (lang: (typeof LOCALES)[number], path: string) => `${base}${lp(lang, path)}`;
  const pages: { path: string; priority: number; image?: string }[] = [
    { path: "/", priority: 1, image: HERO_PHOTO },
    { path: "/thue-xe", priority: 0.9 },
    ...VEHICLE_PAGES.map((v) => ({ path: v.path, priority: 0.9, image: CAR_PHOTOS[v.vehicleType] })),
    ...routes.map((r) => ({ path: routePath(r), priority: 0.8, image: placePhoto(r.destination.code === HUB_CODE ? r.origin.code : r.destination.code) })),
    { path: "/chuyen-xe", priority: 0.6 },
    { path: "/gioi-thieu", priority: 0.5 },
    { path: "/lien-he", priority: 0.5 },
    { path: "/chinh-sach", priority: 0.3 },
  ];
  // Cẩm nang chỉ có tiếng Việt.
  const guides = articles.map((a) => ({ url: url("vi", articlePath(a)), lastModified: a.updatedAt, priority: 0.7 }));
  return [
    ...pages.flatMap(({ path, priority, image }) =>
      LOCALES.map((lang) => ({
        url: url(lang, path),
        priority,
        alternates: { languages: { ...Object.fromEntries(LOCALES.map((l) => [l, url(l, path)])), "x-default": url("vi", path) } },
        ...(image ? { images: [`${base}${image}`] } : {}),
      })),
    ),
    ...(guides.length ? [{ url: url("vi", "/cam-nang"), priority: 0.7 }] : []),
    ...guides,
  ];
}
