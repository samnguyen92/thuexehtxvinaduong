import { coverOf } from "@/lib/guide-images";

/** Ảnh trang khách, tạo bằng AI ở /admin/hinh-anh rồi chép vào public/hinh/trang-chu. */
const DIR = "/hinh/trang-chu";

export const HERO_PHOTO = `${DIR}/dau-trang.webp`;
/** Xe minh hoạ, không phải xe của HTX: chỗ nào hiện cũng phải ghi "Ảnh minh hoạ". */
export const CAR_PHOTOS: Record<string, string> = { "4_SEAT": `${DIR}/xe-4-cho.webp`, "7_SEAT": `${DIR}/xe-7-cho.webp` };

/** Hình vẽ minh hoạ tông đen đỏ, tự vẽ. */
export const artOf = (name: string) => `/hinh/minh-hoa/${name}.svg`;

/** Nơi nào chưa có ảnh chụp thì thẻ dùng hình vẽ của cẩm nang. */
const PLACES: Record<string, string> = {
  VUNG_TAU: `${DIR}/vung-tau.webp`,
  DA_LAT: `${DIR}/da-lat.webp`,
  CAN_GIO: `${DIR}/can-gio.webp`,
  CAN_THO: `${DIR}/can-tho.webp`,
  PHAN_THIET: `${DIR}/phan-thiet.webp`,
  TRA_VINH: `${DIR}/tra-vinh.webp`,
};

export const placePhoto = (zoneCode: string) => PLACES[zoneCode] ?? coverOf(zoneCode).src;
export const heroPhoto = (zoneCode: string) => PLACES[zoneCode] ?? HERO_PHOTO;
