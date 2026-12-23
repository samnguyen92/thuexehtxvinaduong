import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArticleGrid } from "@/components/site/article-list";
import { listArticles } from "@/lib/articles";

// Đăng, sửa bài gọi revalidateSite(); mốc này chỉ để phòng hờ.
export const revalidate = 3600;

const title = "Cẩm nang đi xe từ TP.HCM";
const description = "Đi giờ nào đỡ đông, chọn xe mấy chỗ, chuẩn bị gì cho chuyến đi Vũng Tàu, Đà Lạt, miền Tây. Kinh nghiệm từ HTX Vinaduong.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/cam-nang" },
  openGraph: { type: "website", siteName: "HTX Vinaduong", title, description, images: ["/brand/og.png"] },
};

export default async function ArticlesPage({ params }: PageProps<"/[lang]/cam-nang">) {
  // Cẩm nang chỉ có tiếng Việt: khách đổi sang tiếng Anh thì về trang chủ tiếng Anh.
  if ((await params).lang !== "vi") redirect("/en");
  const articles = await listArticles();
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <h1 className="font-heading text-3xl font-bold text-balance sm:text-4xl">{title}</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">Đi giờ nào đỡ đông, chọn xe mấy chỗ, chuẩn bị gì trước khi lên đường.</p>
      {articles.length ? <ArticleGrid articles={articles} heading="h2" /> : <p className="mt-6">HTX đang soạn những bài đầu tiên, mời bạn quay lại sau.</p>}
    </main>
  );
}
