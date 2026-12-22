import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/time";
import { AddDocuments } from "./add-documents";
import { DocumentList } from "./document-list";

export const metadata: Metadata = { title: "Tài liệu cho AI" };

// Đọc PDF hoặc tải trang web có thể mất vài chục giây.
export const maxDuration = 60;

export default async function DocumentsPage() {
  await requireAdmin();
  const rows = await db.query.documents.findMany({
    orderBy: [desc(schema.documents.updatedAt)],
    columns: { id: true, title: true, source: true, sourceUrl: true, charCount: true, active: true, updatedAt: true },
  });
  const docs = rows.map((r) => ({ ...r, updatedAt: formatDateTime(r.updatedAt) }));
  return (
    <>
      <PageHeader
        title="Tài liệu cho AI"
        description="AI tra cứu ở đây khi trả lời khách trên website và Zalo: quy định hành lý, trẻ em, hoá đơn, dịch vụ khác của HTX..."
      />
      <p className="mb-6 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
        Chỉ nạp thông tin khách được phép biết: AI có thể nói lại mọi điều trong tài liệu. Giá chuyến luôn lấy từ Vùng &amp; bảng giá, không lấy từ tài liệu.
      </p>
      <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <AddDocuments files={docs.filter((d) => d.source === "file").map((d) => ({ id: d.id, title: d.title }))} />
        <DocumentList docs={docs} />
      </div>
    </>
  );
}
