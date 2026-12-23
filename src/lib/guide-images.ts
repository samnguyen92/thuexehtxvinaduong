/**
 * Hình cẩm nang trong public/hinh/cam-nang, vẽ riêng cho HTX nên dùng tự do.
 * Hình bìa 1200x630 (JPG để Facebook, Zalo hiện được khi chia sẻ link), hình trong bài 1600x1000.
 */
const DIR = "/hinh/cam-nang";

const COVERS: Record<string, { file: string; alt: string }> = {
  VUNG_TAU: { file: "vung-tau", alt: "Xe chạy ven biển Vũng Tàu lúc bình minh, tượng Chúa trên núi" },
  DA_LAT: { file: "da-lat", alt: "Xe chạy giữa rừng thông và đồi núi Đà Lạt trong sương" },
  CAN_GIO: { file: "can-gio", alt: "Phà chở xe qua sông giữa rừng ngập mặn Cần Giờ" },
  CAN_THO: { file: "can-tho", alt: "Ghe trái cây trên chợ nổi lúc rạng đông, phía sau là cầu Cần Thơ" },
  PHAN_THIET: { file: "phan-thiet", alt: "Xe chạy ngang đồi cát và biển Mũi Né" },
  TRA_VINH: { file: "tra-vinh", alt: "Chùa Khmer, cây thốt nốt và ruộng lúa Trà Vinh" },
};
const DEFAULT_COVER = { file: "chung", alt: "Xe rời thành phố lúc hoàng hôn" };

/** Hình bìa theo nơi bài nói tới; bài không gắn nơi nào dùng hình chung. */
export function coverOf(zoneCode?: string | null) {
  const c = (zoneCode && COVERS[zoneCode]) || DEFAULT_COVER;
  return { src: `${DIR}/${c.file}.jpg`, alt: c.alt };
}

/** Hình để chèn vào bài khi soạn. */
export const GUIDE_IMAGES = [
  { src: `${DIR}/gio-di-vung-tau.webp`, alt: "Cuối tuần đi Vũng Tàu: nên đi trưa hoặc tối thứ Sáu, sáng sớm thứ Bảy; về sáng hoặc tối muộn Chủ nhật; tránh chiều thứ Sáu và chiều Chủ nhật" },
  { src: `${DIR}/chon-xe-4-hay-7-cho.webp`, alt: "Xe 4 chỗ hợp 1 đến 3 khách, 4 khách nếu ít hành lý; xe 7 chỗ hợp 4 đến 6 khách" },
  { src: `${DIR}/so-do-di-can-gio.webp`, alt: "Đường đi Cần Giờ: trung tâm TP.HCM, Nhà Bè, phà Bình Khánh, Đảo Khỉ, chợ Hàng Dương, bãi biển 30/4" },
  { src: `${DIR}/hai-cach-di-cho-noi.webp`, alt: "Hai cách đi chợ nổi Cái Răng: tới Cần Thơ từ chiều hôm trước, hoặc khởi hành lúc khuya để tới nơi khi gần sáng" },
  { src: `${DIR}/phu-hieu-tren-xe.webp`, alt: "Phù hiệu ở góc trên kính trước phía ghế phụ, dòng chữ XE HỢP ĐỒNG trên kính trước và kính sau, biển số trùng với phù hiệu và hợp đồng" },
  ...[...Object.values(COVERS), DEFAULT_COVER].map((c) => ({ src: `${DIR}/${c.file}.jpg`, alt: c.alt })),
];
