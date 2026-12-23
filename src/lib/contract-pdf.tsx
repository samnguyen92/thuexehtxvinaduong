import "server-only";
import path from "node:path";
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { FullOrder } from "./orders";
import { PAYMENT_MODE_LABELS, VEHICLE_LABELS, formatVnd } from "./labels";
import type { BookingRules, Company } from "./settings";
import { formatDateTime, formatDuration } from "./time";

const FONT_DIR = path.join(process.cwd(), "src/assets/fonts");
Font.register({
  family: "BeVietnamPro",
  fonts: [
    { src: path.join(FONT_DIR, "BeVietnamPro_400Regular.ttf"), fontWeight: 400 },
    { src: path.join(FONT_DIR, "BeVietnamPro_600SemiBold.ttf"), fontWeight: 600 },
    { src: path.join(FONT_DIR, "BeVietnamPro_700Bold.ttf"), fontWeight: 700 },
  ],
});
// Không ngắt từ tiếng Việt bằng gạch nối.
Font.registerHyphenationCallback((word) => [word]);

const s = StyleSheet.create({
  page: { fontFamily: "BeVietnamPro", fontSize: 10, padding: 40, lineHeight: 1.45, color: "#1a1a1a" },
  center: { textAlign: "center" },
  nation: { textAlign: "center", fontWeight: 700, fontSize: 10.5 },
  motto: { textAlign: "center", fontWeight: 600, marginBottom: 14 },
  title: { textAlign: "center", fontWeight: 700, fontSize: 15, marginTop: 6, marginBottom: 4, lineHeight: 1.2, color: "#c8102e" },
  number: { textAlign: "center", marginBottom: 10 },
  basis: { fontSize: 9, fontStyle: "normal", color: "#444", marginBottom: 2 },
  h: { fontWeight: 700, marginTop: 10, marginBottom: 3 },
  row: { flexDirection: "row" },
  label: { width: 150, color: "#555" },
  value: { flex: 1 },
  bold: { fontWeight: 600 },
  bullet: { marginLeft: 8 },
  signs: { flexDirection: "row", marginTop: 24 },
  sign: { flex: 1, alignItems: "center" },
  stamp: { marginTop: 8, borderWidth: 1, borderColor: "#c8102e", color: "#c8102e", padding: 6, fontSize: 9, textAlign: "center" },
  footer: { position: "absolute", bottom: 20, left: 40, right: 40, fontSize: 8, color: "#888", textAlign: "center" },
});

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.row}>
      <Text style={s.label}>{label}</Text>
      <Text style={s.value}>{value}</Text>
    </View>
  );
}

function ContractDoc({
  order,
  company,
  rules,
  durationMinutes,
}: {
  order: FullOrder;
  company: Company;
  rules: BookingRules;
  durationMinutes: number | null;
}) {
  const v = order.vehicle;
  const d = order.driver;
  const remaining = order.totalPrice - order.amountPaid;
  const noDeposit = order.paymentMode === "PAY_DRIVER";
  const signedAt = order.confirmedAt ?? new Date();
  return (
    <Document title={`Hợp đồng vận chuyển ${order.contractNumber ?? order.code}`} author={company.name} language="vi">
      <Page size="A4" style={s.page}>
        <Text style={s.nation}>CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM</Text>
        <Text style={s.motto}>Độc lập – Tự do – Hạnh phúc</Text>
        <Text style={s.title}>HỢP ĐỒNG VẬN CHUYỂN HÀNH KHÁCH</Text>
        <Text style={s.number}>Số: {order.contractNumber ?? `HD${order.code}`} · Mã chuyến: {order.code}</Text>

        <Text style={s.basis}>– Căn cứ Bộ luật Dân sự năm 2015;</Text>
        <Text style={s.basis}>– Căn cứ Luật Đường bộ và Luật Trật tự, an toàn giao thông đường bộ năm 2024;</Text>
        <Text style={s.basis}>– Căn cứ quy định của Chính phủ về kinh doanh vận tải bằng xe ô tô theo hợp đồng;</Text>
        <Text style={s.basis}>– Căn cứ nhu cầu và thoả thuận của hai bên.</Text>

        <Text style={s.h}>BÊN A – BÊN VẬN CHUYỂN</Text>
        <Line label="Đơn vị" value={company.name} />
        <Line label="Mã số thuế" value={company.taxCode || "—"} />
        <Line label="Giấy phép KD vận tải" value={company.transportLicense || "—"} />
        <Line label="Địa chỉ" value={company.address || "—"} />
        <Line label="Điện thoại" value={company.hotline || "—"} />

        <Text style={s.h}>BÊN B – BÊN THUÊ VẬN CHUYỂN</Text>
        <Line label="Họ tên" value={order.customer.fullName} />
        <Line label="Điện thoại" value={order.customer.phone} />

        <Text style={s.h}>Điều 1. Phương tiện và người lái xe</Text>
        <Line label="Biển số xe" value={v?.licensePlate ?? "—"} />
        <Line label="Loại xe" value={`${VEHICLE_LABELS[order.vehicleType]}${v?.model ? ` – ${v.model}` : ""}${v?.color ? `, màu ${v.color}` : ""}`} />
        <Line label="Số phù hiệu" value={v?.badgeNumber ?? "—"} />
        <Line label="Người lái xe" value={d?.fullName ?? "—"} />
        <Line label="Số GPLX" value={d?.licenseNumber ?? "—"} />
        <Line label="Điện thoại lái xe" value={d?.phone ?? "—"} />

        <Text style={s.h}>Điều 2. Hành trình</Text>
        <Line label="Tuyến" value={`Từ ${order.originZone.name} đến ${order.destinationZone.name} ${order.returnTime ? "và ngược lại (khứ hồi)" : "(một chiều)"}`} />
        <Line label="Điểm đón" value={order.pickupAddress} />
        <Line label="Điểm trả" value={order.dropoffAddress} />
        <Line label="Thời gian đón" value={formatDateTime(order.pickupTime)} />
        {order.returnTime ? <Line label="Thời gian đón chiều về" value={`${formatDateTime(order.returnTime)}, đón tại điểm trả và đưa về điểm đón`} /> : null}
        {durationMinutes ? <Line label="Thời gian dự kiến" value={`khoảng ${formatDuration(durationMinutes)}${order.returnTime ? " mỗi chiều" : ""}`} /> : null}
        <Line label="Số hành khách" value={String(order.passengerCount)} />
        {order.note ? <Line label="Ghi chú" value={order.note} /> : null}

        <Text style={s.h}>Điều 3. Giá cước và thanh toán</Text>
        <Line label="Giá trọn gói" value={`${formatVnd(order.totalPrice)} (${order.returnTime ? "cả hai chiều, " : ""}đã gồm nhiên liệu, phí đường bộ, lái xe)`} />
        <Line label="Hình thức" value={PAYMENT_MODE_LABELS[order.paymentMode]} />
        <Line label="Bên B đã thanh toán" value={noDeposit && order.amountPaid === 0 ? "Chưa thanh toán (không yêu cầu đặt cọc)" : `${formatVnd(order.amountPaid)} cho Bên A (chuyển khoản)`} />
        <Line label="Còn lại" value={remaining > 0 ? `${formatVnd(remaining)} – Bên B trả trực tiếp cho lái xe khi kết thúc chuyến` : "Không"} />

        <Text style={s.h}>Điều 4. Huỷ chuyến</Text>
        {noDeposit ? (
          <Text style={s.bullet}>– Bên B huỷ trước giờ đón: không mất phí, báo sớm nhất có thể để Bên A sắp xếp lại xe.</Text>
        ) : (
          <>
        <Text style={s.bullet}>– Bên B huỷ trước giờ đón từ {rules.freeCancelHours} giờ trở lên: Bên A hoàn lại toàn bộ số tiền đã thanh toán.</Text>
        <Text style={s.bullet}>
          – Bên B huỷ trong vòng {rules.freeCancelHours} giờ trước giờ đón: Bên A giữ khoản cọc bằng {order.feePercent}% giá cước ({formatVnd(order.platformFee)}), hoàn phần Bên B đã trả vượt khoản này.
        </Text>
          </>
        )}
        <Text style={s.bullet}>
          – Lái xe không thực hiện được chuyến: Bên A bố trí xe và lái xe khác, giữ nguyên giá cước; nếu Bên B không đồng ý thì Bên A hoàn toàn bộ số tiền đã thanh toán.
        </Text>
        <Text style={s.bullet}>– Bên A huỷ hoặc không bố trí được xe: hoàn toàn bộ số tiền đã thanh toán.</Text>

        <Text style={s.h}>Điều 5. Trách nhiệm các bên</Text>
        <Text style={s.bullet}>– Bên A bố trí xe và lái xe đúng thông tin tại Điều 1, đón đúng giờ, chạy đúng hành trình, bảo đảm an toàn cho hành khách và hành lý.</Text>
        <Text style={s.bullet}>– Bên B cung cấp đúng thông tin, có mặt đúng giờ, thanh toán đủ giá cước và chấp hành quy định khi đi xe.</Text>
        <Text style={s.bullet}>– Tranh chấp được giải quyết bằng thương lượng; không thương lượng được thì theo quy định của pháp luật.</Text>

        <Text style={{ marginTop: 10 }}>
          Hợp đồng được lập dưới dạng điện tử, có hiệu lực từ {formatDateTime(signedAt)} {noDeposit ? "khi Bên A xác nhận chuyến" : "khi Bên B hoàn tất thanh toán"} và kết thúc khi
          chuyến đi hoàn thành.
        </Text>

        <View style={s.signs}>
          <View style={s.sign}>
            <Text style={s.bold}>ĐẠI DIỆN BÊN A</Text>
            <Text style={s.stamp}>Đã xác nhận điện tử{"\n"}{company.shortName}</Text>
          </View>
          <View style={s.sign}>
            <Text style={s.bold}>BÊN B</Text>
            <Text style={s.stamp}>{noDeposit ? "Đã xác nhận khi đặt xe" : "Đã xác nhận bằng thanh toán"}{"\n"}{order.customer.fullName}</Text>
          </View>
        </View>

        <Text style={s.footer} fixed>
          Hợp đồng điện tử lập trên hệ thống đặt xe của {company.name}. Mã chuyến {order.code}.
        </Text>
      </Page>
    </Document>
  );
}

export function renderContractPdf(args: Parameters<typeof ContractDoc>[0]) {
  return renderToBuffer(<ContractDoc {...args} />);
}
