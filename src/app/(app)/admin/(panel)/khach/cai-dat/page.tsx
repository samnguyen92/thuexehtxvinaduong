import type { Metadata } from "next";
import { Download, Unplug } from "lucide-react";
import { Field } from "@/components/form-field";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { requireAdmin } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { formatDateTime } from "@/lib/time";
import { SettingsForm } from "../../cai-dat/settings-form";
import { ActionButton } from "../../telegram/action-button";
import { revokeExtensionToken, saveLeadSettings } from "../actions";
import { KhachNav } from "../khach-nav";
import { ExtensionToken } from "./extension-token";

export const metadata: Metadata = { title: "Cài đặt tìm khách" };

export default async function LeadSettingsPage() {
  await requireAdmin();
  const [cfg, ai] = await Promise.all([getSetting("leads"), getSetting("ai")]);
  return (
    <>
      <PageHeader title="Cài đặt tìm khách" description="Mức chi, cách lọc bài và tiện ích gửi bài từ Facebook." />
      <KhachNav current="/admin/khach/cai-dat" />
      <div className="grid min-w-0 grid-cols-1 gap-6">
        <SettingsForm title="Cách tìm và lọc" action={saveLeadSettings}>
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="autoScan" defaultChecked={cfg.autoScan} className="mt-0.5 size-4 accent-primary" />
            <span>
              <b className="font-medium">Tự động tìm khách</b>
              <span className="block text-muted-foreground">Chạy các chiến dịch theo giờ đã đặt, và đưa khách chat website để lại số nhưng chưa đặt xe vào hộp thư.</span>
            </span>
          </label>
          <Field label="Mức chi tối đa mỗi ngày (USD)" hint="Hết mức này AI dừng tới hôm sau. Bài gửi vào vẫn được lưu ở mục Ấm.">
            <Input name="dailyUsd" inputMode="decimal" defaultValue={String(cfg.dailyUsd).replace(".", ",")} required />
          </Field>
          <Field label="Xoá khách chưa chốt sau (ngày)" hint="Tính từ lần cập nhật cuối. Khách đã chốt được giữ lại, bài AI loại xoá sau 7 ngày.">
            <Input name="retentionDays" type="number" min={7} max={90} defaultValue={cfg.retentionDays} required />
          </Field>
          <Field label="Model AI" wide hint={`Để trống để dùng chung với AI đặt xe (${ai.model}).`}>
            <Input name="model" defaultValue={cfg.model} placeholder={ai.model} />
          </Field>
          <Field label="Bài đăng nào là khách" wide hint="Áp dụng cho bài gửi từ Facebook, file CSV, nhập tay và khách chat.">
            <Textarea name="postFilter" rows={5} maxLength={2000} defaultValue={cfg.postFilter} required />
          </Field>
        </SettingsForm>

        <section className="grid gap-4 rounded-xl border bg-background p-4 text-sm">
          <div>
            <h2 className="text-base font-medium">Tiện ích Chrome “Gửi cho bot”</h2>
            <p className="text-muted-foreground">Khi đọc Facebook thấy bài cần thuê xe, bôi đen bài, bấm chuột phải rồi chọn Gửi cho bot. Tiện ích chỉ gửi đoạn bạn bôi đen, không tự đọc hay tự quét trang.</p>
          </div>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              Tải tiện ích về máy rồi giải nén.
              <span className="mt-1.5 block">
                <a href="/tien-ich/gui-cho-bot.zip" download className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <Download /> Tải tiện ích
                </a>
              </span>
            </li>
            <li>
              Trong Chrome, mở <code className="rounded bg-muted px-1">chrome://extensions</code>, bật <b>Chế độ dành cho nhà phát triển</b>, bấm <b>Tải tiện ích đã giải nén</b> và chọn thư mục vừa giải nén.
            </li>
            <li>Tạo mã kết nối bên dưới, bấm biểu tượng tiện ích trên thanh Chrome và dán mã vào.</li>
          </ol>
          <ExtensionToken connected={Boolean(cfg.extTokenHash)} />
          {cfg.extTokenHash && (
            <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
              Mã đang dùng được tạo lúc {formatDateTime(new Date(cfg.extTokenAt))}.
              <ActionButton action={revokeExtensionToken} size="sm" variant="ghost" confirmText="Ngắt mọi máy đang dùng tiện ích?">
                <Unplug /> Ngắt
              </ActionButton>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
