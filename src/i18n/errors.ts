import type { Locale } from "./config";

/**
 * Thông báo từ server (viết bằng tiếng Việt trong lib/) → tiếng Anh cho trang khách.
 * Câu cố định tra thẳng; câu có số dùng biểu thức chính quy. Câu chưa có bản dịch giữ nguyên tiếng Việt.
 */
const EXACT: Record<string, string> = {
  "Chọn điểm đi": "Choose where to start",
  "Chọn điểm đến": "Choose a destination",
  "Chọn hạng xe": "Choose a car type",
  "Chọn giờ đón": "Choose a pickup time",
  "Chọn ngày giờ đón": "Choose a pickup date and time",
  "Chọn ngày và giờ đón": "Choose a pickup date and time",
  "Chọn ngày giờ về": "Choose a return date and time",
  "Hiện chưa nhận đặt khứ hồi, vui lòng đặt từng chiều": "Round trips are not available right now. Please book each way separately",
  "Tuyến này chưa nhận đặt khứ hồi, vui lòng đặt từng chiều": "Round trips are not available on this route. Please book each way separately",
  "Nhập họ tên": "Enter your full name",
  "Số điện thoại không hợp lệ": "Invalid phone number",
  "Nhập địa chỉ đón cụ thể": "Enter a pickup address",
  "Nhập địa chỉ trả cụ thể": "Enter a drop-off address",
  "Số khách không hợp lệ": "Invalid number of passengers",
  "Giá không hợp lệ": "Invalid price",
  "Không gửi được đơn, vui lòng thử lại": "Could not send the booking, please try again",
  "Hạng xe này hiện chưa nhận đặt": "This car type is not available for booking",
  "Tuyến hoặc hạng xe này hiện chưa nhận đặt": "This route or car type is not available for booking",
  "Giá đề xuất quá cao, vui lòng kiểm tra lại": "That offer is too high, please check it",
  "Chỉ nhận đặt trước tối đa 90 ngày": "Bookings can be made up to 90 days ahead",
  "Số khách vượt quá số chỗ của xe": "Too many passengers for this car",
  "Số điện thoại này đang có 3 đơn chờ xử lý": "This phone number already has 3 open bookings",
  "Số điện thoại này đang có 3 đơn chờ xử lý. Vui lòng liên hệ hotline nếu cần đặt thêm.":
    "This phone number already has 3 open bookings. Please call our hotline to book more.",
  "Bạn đặt quá nhiều đơn trong thời gian ngắn, vui lòng thử lại sau": "Too many bookings in a short time, please try again later",
  "Không tìm thấy đơn": "Booking not found",
  "Đơn đã có tài xế khác nhận": "A driver has already accepted this booking",
  "Đơn vừa có tài xế nhận, không đổi giá được": "A driver just accepted this booking, so the price can no longer change",
  "Đơn đã thanh toán, không đổi giá được": "This booking is paid, so the price can no longer change",
  "Giá mới phải cao hơn giá hiện tại": "The new price must be higher than the current one",
  "Giá mới quá cao": "The new price is too high",
  "Không đổi được cách thanh toán lúc này": "The payment option can't be changed right now",
  "Đơn đang chạy hoặc đã kết thúc, không huỷ được": "This trip is under way or finished and can't be cancelled",
  "Đơn vừa thay đổi, vui lòng tải lại": "The booking just changed, please reload the page",
  "Chọn ngân hàng": "Choose a bank",
  "Số tài khoản không hợp lệ": "Invalid account number",
  "Nhập tên chủ tài khoản": "Enter the account holder's name",
  "Chọn số sao": "Choose a star rating",
  "Nhận xét tối đa 600 ký tự": "Comments can be up to 600 characters",
  "Chỉ đánh giá được khi chuyến đã hoàn thành": "You can review a trip once it is completed",
  "Đã quá hạn đánh giá chuyến này": "The review period for this trip has ended",
  "Đơn này không có khoản cần hoàn": "This booking has nothing to refund",
  "Đơn không có khoản cần hoàn": "This booking has nothing to refund",
  "Chuyến này vừa có khách khác đặt hoặc đã đóng": "Someone else just booked this trip, or it has closed",
  "Tài xế vừa nhận chuyến khác trùng giờ, chuyến này không còn": "The driver just took another trip at this time; this trip is no longer available",
  "Nhập mã đơn (vd TX261208001)": "Enter your booking code (e.g. TX261208001)",
  "Không tìm thấy đơn khớp mã và số điện thoại": "No booking matches that code and phone number",
  // Lý do huỷ do hệ thống ghi
  "Khách huỷ": "Cancelled by you",
  "Admin huỷ": "Cancelled by the cooperative",
  "Tài xế huỷ": "Cancelled by the driver",
  "Tài xế không chạy được": "The driver could not make the trip",
  "Quá hạn thanh toán": "Payment time ran out",
  "Không có tài xế nhận trước giờ đón": "No driver accepted before pickup time",
  // Thông báo thành công
  "Đã cập nhật giá, tài xế sẽ thấy giá mới": "Price updated; drivers now see your new offer",
  "Đã gửi số tài khoản. HTX sẽ chuyển hoàn sớm.": "Account received. We will send your refund soon.",
  "Đã huỷ đơn": "Booking cancelled",
  "Đã huỷ đơn. Huỷ sát giờ đón nên không hoàn cọc theo chính sách.":
    "Booking cancelled. As it was close to pickup time, the deposit is not refunded under our policy.",
};

const PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Giá chuyến này là (.+), vui lòng tải lại trang để đặt đúng giá$/, (m) => `The fare for this trip is ${m[1]}. Please reload the page to book at this fare`],
  [/^Giá đề xuất thấp nhất là (.+)$/, (m) => `The lowest offer is ${m[1]}`],
  [/^Vui lòng đặt trước giờ đón ít nhất (\d+) giờ$/, (m) => `Please book at least ${m[1]} hours before pickup`],
  [/^Giờ về phải từ (.+) đến (.+)$/, (m) => `The return pickup must be between ${m[1]} and ${m[2]}`],
  [/^Giờ đón phải trong khung (.+)$/, (m) => `Pickup must be within ${m[1]}`],
  [/^Đã huỷ đơn\. HTX sẽ hoàn (.+), vui lòng nhập số tài khoản nhận tiền\.$/, (m) => `Booking cancelled. We will refund ${m[1]}; please enter an account to receive it.`],
];

export function tr(message: string, lang: Locale): string {
  if (lang === "vi") return message;
  const exact = EXACT[message];
  if (exact) return exact;
  for (const [re, fn] of PATTERNS) {
    const m = message.match(re);
    if (m) return fn(m);
  }
  return message;
}

/** Dịch kết quả Server Action ({ ok, error } / { ok, message }) cho trang khách. */
export function trResult<T extends { ok: boolean; error?: string; message?: string }>(res: T, lang: Locale): T {
  if (lang === "vi") return res;
  return {
    ...res,
    ...(res.error ? { error: tr(res.error, lang) } : {}),
    ...(res.message ? { message: tr(res.message, lang) } : {}),
  };
}
