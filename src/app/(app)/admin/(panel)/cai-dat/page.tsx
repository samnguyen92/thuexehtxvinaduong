import type { Metadata } from "next";
import { Field } from "@/components/form-field";
import { PageHeader } from "@/components/page-header";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/ui/native-select";
import { requireAdmin } from "@/lib/auth";
import { BANKS } from "@/lib/banks";
import { getSetting } from "@/lib/settings";
import { saveBank, saveCompany, saveRules } from "./actions";
import { PasswordForm } from "./password-form";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Cài đặt" };

export default async function SettingsPage() {
  const [admin, company, bank, rules] = await Promise.all([
    requireAdmin(),
    getSetting("company"),
    getSetting("bank"),
    getSetting("booking_rules"),
  ]);
  const missing = !company.taxCode || !company.transportLicense || !bank.accountNumber;

  return (
    <>
      <PageHeader title="Cài đặt" description="Thông tin pháp lý, tài khoản nhận tiền và luật đặt xe." />
      {missing && (
        <p className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Chưa đủ mã số thuế, số giấy phép kinh doanh vận tải hoặc tài khoản nhận tiền. Khách sẽ chưa
          thanh toán được và hợp đồng sẽ thiếu thông tin.
        </p>
      )}
      <div className="grid min-w-0 grid-cols-1 gap-6">
        <SettingsForm
          title="Thông tin công ty"
          description="Hiển thị ở chân trang, trang đơn và hợp đồng vận chuyển để khách tin tưởng."
          action={saveCompany}
        >
          <Field label="Tên đầy đủ" wide>
            <Input name="name" defaultValue={company.name} required />
          </Field>
          <Field label="Tên ngắn">
            <Input name="shortName" defaultValue={company.shortName} />
          </Field>
          <Field label="Mã số thuế">
            <Input name="taxCode" defaultValue={company.taxCode} />
          </Field>
          <Field label="Số giấy phép kinh doanh vận tải">
            <Input name="transportLicense" defaultValue={company.transportLicense} />
          </Field>
          <Field label="Năm bắt đầu hoạt động" hint="vd 2015. Trang chủ hiện số năm kinh nghiệm.">
            <Input name="foundedYear" inputMode="numeric" defaultValue={company.foundedYear} />
          </Field>
          <Field label="Hotline">
            <Input name="hotline" type="tel" defaultValue={company.hotline} />
          </Field>
          <Field label="Địa chỉ" wide>
            <Input name="address" defaultValue={company.address} />
          </Field>
          <Field label="Email">
            <Input name="email" type="email" defaultValue={company.email} />
          </Field>
          <Field label="Link Zalo OA" hint="vd https://zalo.me/xxxxxxxx">
            <Input name="zaloOaUrl" type="url" defaultValue={company.zaloOaUrl} />
          </Field>
        </SettingsForm>

        <SettingsForm
          title="Tài khoản nhận tiền (VietQR)"
          description="Khách quét mã VietQR để chuyển cọc hoặc thanh toán toàn bộ vào tài khoản này."
          action={saveBank}
        >
          <Field label="Ngân hàng">
            <NativeSelect name="bankBin" defaultValue={bank.bankBin}>
              <option value="">Chọn ngân hàng</option>
              {BANKS.map((b) => (
                <option key={b.bin} value={b.bin}>
                  {b.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Số tài khoản">
            <Input name="accountNumber" inputMode="numeric" defaultValue={bank.accountNumber} />
          </Field>
          <Field label="Tên chủ tài khoản" wide>
            <Input name="accountName" defaultValue={bank.accountName} placeholder="HTX VAN TAI VINADUONG" />
          </Field>
        </SettingsForm>

        <SettingsForm title="Luật đặt xe" action={saveRules}>
          <label className="flex items-start gap-3 rounded-lg border p-3 sm:col-span-2">
            <Switch name="depositRequired" defaultChecked={rules.depositRequired} className="mt-0.5" />
            <span className="grid gap-1">
              <span className="text-sm font-medium">Khách phải đặt cọc</span>
              <span className="text-xs text-muted-foreground">
                Bật: có tài xế nhận, khách cọc hoặc trả hết thì chuyến mới chốt. Tắt: có tài xế là chốt ngay, khách trả tài xế cuối chuyến, phí HTX tự ghi
                vào công nợ tài xế khi hoàn thành. Chỉ áp dụng cho đơn đặt sau khi lưu.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 rounded-lg border p-3 sm:col-span-2">
            <Switch name="bargaining" defaultChecked={rules.bargaining} className="mt-0.5" />
            <span className="grid gap-1">
              <span className="text-sm font-medium">Cho khách trả giá</span>
              <span className="text-xs text-muted-foreground">
                Bật: khách đề xuất giá thấp hơn bảng giá, tối đa theo mức bên dưới, mỗi lần bấm 20.000đ. Tắt: khách đặt đúng giá bảng, ô trả giá không
                hiện. Đơn đã đặt giữ nguyên giá.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 rounded-lg border p-3 sm:col-span-2">
            <Switch name="roundTrip" defaultChecked={rules.roundTrip} className="mt-0.5" />
            <span className="grid gap-1">
              <span className="text-sm font-medium">Cho đặt khứ hồi</span>
              <span className="text-xs text-muted-foreground">
                Bật: khách chọn thêm giờ về, một tài xế chạy cả hai chiều, chiều về được giảm theo mức bên dưới. Tắt: web chỉ nhận
                một chiều và mời khách liên hệ HTX để báo giá khứ hồi. Đơn đã đặt giữ nguyên.
              </span>
            </span>
          </label>
          <Field label="Giảm giá chiều về (%)" hint="Tính trên giá bảng của chiều về. Chỉ dùng khi bật khứ hồi.">
            <Input name="returnDiscountPercent" inputMode="numeric" defaultValue={rules.returnDiscountPercent} />
          </Field>
          <Field label="Khứ hồi: giờ về cách giờ đi tối đa (ngày)" hint="Xe và tài xế chờ khách trong thời gian này.">
            <Input name="maxReturnDays" inputMode="numeric" defaultValue={rules.maxReturnDays} />
          </Field>
          <Field label="Phí nền tảng HTX (%)" hint="Tính trên giá chốt. Cũng là mức cọc khi bật đặt cọc.">
            <Input name="feePercent" inputMode="numeric" defaultValue={rules.feePercent} />
          </Field>
          <Field label="Khách được trả giá thấp hơn tối đa (đồng)" hint="Chỉ dùng khi bật trả giá.">
            <Input name="maxDiscount" inputMode="numeric" defaultValue={rules.maxDiscount} />
          </Field>
          <Field label="Hạn thanh toán sau khi tài xế nhận (phút)">
            <Input name="paymentTimeoutMinutes" inputMode="numeric" defaultValue={rules.paymentTimeoutMinutes} />
          </Field>
          <Field label="Nhắc khách tăng giá sau (phút)" hint="Khi chưa có tài xế nhận đơn.">
            <Input name="noDriverRemindMinutes" inputMode="numeric" defaultValue={rules.noDriverRemindMinutes} />
          </Field>
          <Field label="Huỷ miễn phí trước giờ đón (giờ)" hint="Huỷ muộn hơn mốc này thì mất cọc.">
            <Input name="freeCancelHours" inputMode="numeric" defaultValue={rules.freeCancelHours} />
          </Field>
          <Field label="Đặt trước giờ đón tối thiểu (giờ)">
            <Input name="minLeadHours" inputMode="decimal" defaultValue={rules.minLeadHours} />
          </Field>
          <Field label="Giá tài xế đăng chuyến thấp nhất (% bảng giá)" hint="Tài xế không đăng được chuyến rẻ hơn mức này.">
            <Input name="emptyTripMinPercent" inputMode="numeric" defaultValue={rules.emptyTripMinPercent} />
          </Field>
        </SettingsForm>

        <div id="mat-khau" className="scroll-mt-20">
          <PasswordForm email={admin.email} />
        </div>
      </div>
    </>
  );
}
