import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdmin } from "@/lib/auth";
import { chatsNeedingStaff } from "@/lib/chat";
import { hotLeadsWaiting } from "@/lib/leads/store";
import { reviewsToModerate } from "@/lib/reviews";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireAdmin();
  const [chats, reviews, leads] = await Promise.all([chatsNeedingStaff(), reviewsToModerate(), hotLeadsWaiting()]);
  return (
    <AdminShell user={{ name: user.name, email: user.email }} badges={{ "/admin/chat": chats, "/admin/danh-gia": reviews, "/admin/khach": leads }}>
      {children}
    </AdminShell>
  );
}
