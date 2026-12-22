import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdmin } from "@/lib/auth";
import { chatsNeedingStaff } from "@/lib/chat";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireAdmin();
  const chats = await chatsNeedingStaff();
  return (
    <AdminShell user={{ name: user.name, email: user.email }} badges={{ "/admin/chat": chats }}>
      {children}
    </AdminShell>
  );
}
