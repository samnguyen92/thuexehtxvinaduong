import type { Locale } from "./config";

/** Loại chặng, quyết định icon trên sơ đồ đường đi. */
export type LegKind = "expressway" | "road" | "ferry" | "bridge" | "pass" | "town";
type Guide = { short?: string; places: string[]; via?: [LegKind, string][]; tip?: string; fare?: string };

/**
 * Nội dung riêng của từng nơi cho trang tuyến, theo mã vùng. Vùng chưa có ở đây thì trang tuyến bỏ phần này.
 * `fare`: câu thêm về giá của tuyến có nơi này (vd vé phà), hiện cạnh bảng giá và trong hỏi đáp.
 * `via`: các chặng chính từ TP.HCM tới nơi đó, vẽ thành sơ đồ; chỉ hiện khi một đầu tuyến là TP.HCM, chiều về thì đảo lại.
 * `tip`: một lưu ý ngắn khi đi tuyến này.
 */
const GUIDES: Record<string, Record<Locale, Guide>> = {
  HCM: {
    vi: { short: "TP.HCM", places: ["Nhà riêng, khách sạn ở các quận", "Sân bay Tân Sơn Nhất", "Bến xe, ga Sài Gòn"] },
    en: { places: ["Homes and hotels across the city", "Tan Son Nhat Airport", "Coach stations and Saigon railway station"] },
  },
  CAN_GIO: {
    vi: {
      places: ["Bãi biển 30/4", "Chợ Hàng Dương", "Trung tâm Cần Thạnh", "Đảo Khỉ, rừng ngập mặn"],
      via: [["town", "Nhà Bè"], ["ferry", "Phà Bình Khánh"], ["road", "Đường Rừng Sác"]],
      tip: "Cuối tuần, ngày lễ phà đông, nên đi sớm.",
      fare: "Giá đã gồm vé phà Bình Khánh.",
    },
    en: {
      places: ["30/4 Beach", "Hang Duong market", "Can Thanh centre", "Monkey Island and the mangrove forest"],
      via: [["town", "Nha Be"], ["ferry", "Binh Khanh ferry"], ["road", "Rung Sac road"]],
      tip: "The ferry is busy at weekends and on holidays, so leave early.",
      fare: "The Binh Khanh ferry ticket is included.",
    },
  },
  VUNG_TAU: {
    vi: {
      places: ["Bãi Sau", "Bãi Trước", "Tượng Chúa Kitô Vua", "Khách sạn, villa ở trung tâm"],
      via: [["expressway", "Cao tốc Long Thành – Dầu Giây"]],
      tip: "Chiều thứ Sáu và Chủ nhật hay đông.",
    },
    en: {
      places: ["Back Beach (Bai Sau)", "Front Beach (Bai Truoc)", "Christ the King statue", "Hotels and villas in the centre"],
      via: [["expressway", "Long Thanh – Dau Giay expressway"]],
      tip: "Friday and Sunday afternoons are busy.",
    },
  },
  PHAN_THIET: {
    vi: {
      places: ["Trung tâm Phan Thiết", "Resort ở Hàm Tiến, Mũi Né", "Đồi Cát Bay", "Ga Phan Thiết"],
      via: [["expressway", "Cao tốc Long Thành – Dầu Giây"], ["expressway", "Cao tốc Dầu Giây – Phan Thiết"]],
      tip: "Từ trung tâm Phan Thiết ra Mũi Né thêm khoảng nửa giờ.",
    },
    en: {
      places: ["Phan Thiet centre", "Resorts in Ham Tien and Mui Ne", "Red Sand Dunes", "Phan Thiet railway station"],
      via: [["expressway", "Long Thanh – Dau Giay expressway"], ["expressway", "Dau Giay – Phan Thiet expressway"]],
      tip: "Mui Ne is about half an hour beyond central Phan Thiet.",
    },
  },
  DA_LAT: {
    vi: {
      places: ["Chợ Đà Lạt, hồ Xuân Hương", "Khu hồ Tuyền Lâm", "Khách sạn, homestay trong thành phố"],
      via: [["expressway", "Cao tốc Long Thành – Dầu Giây"], ["road", "Quốc lộ 20"], ["pass", "Đèo Bảo Lộc"]],
      tip: "Đèo nhiều cua, dễ say xe thì ngồi ghế trước.",
    },
    en: {
      places: ["Da Lat market and Xuan Huong Lake", "Tuyen Lam Lake area", "Hotels and homestays in the city"],
      via: [["expressway", "Long Thanh – Dau Giay expressway"], ["road", "National Road 20"], ["pass", "Bao Loc pass"]],
      tip: "The pass has many bends. If you get carsick, sit in front.",
    },
  },
  CAN_THO: {
    vi: {
      places: ["Bến Ninh Kiều", "Chợ nổi Cái Răng", "Sân bay Cần Thơ", "Khách sạn, nhà riêng ở nội thành"],
      via: [["expressway", "Cao tốc Trung Lương – Mỹ Thuận – Cần Thơ"], ["bridge", "Cầu Cần Thơ"]],
      tip: "Muốn đi chợ nổi, nên có mặt từ sáng sớm.",
    },
    en: {
      places: ["Ninh Kieu Wharf", "Cai Rang floating market", "Can Tho Airport", "Hotels and homes in the city"],
      via: [["expressway", "Trung Luong – My Thuan – Can Tho expressway"], ["bridge", "Can Tho Bridge"]],
      tip: "The floating market is best at dawn.",
    },
  },
  TRA_VINH: {
    vi: {
      places: ["Trung tâm Trà Vinh", "Ao Bà Om", "Các chùa Khmer", "Nhà riêng ở các xã lân cận"],
      via: [["bridge", "Cầu Rạch Miễu"], ["bridge", "Cầu Hàm Luông"], ["bridge", "Cầu Cổ Chiên"]],
      tip: "Ngày lễ, tết đoạn qua Bến Tre hay đông.",
    },
    en: {
      places: ["Tra Vinh centre", "Ba Om Pond", "Khmer pagodas", "Homes in nearby communes"],
      via: [["bridge", "Rach Mieu Bridge"], ["bridge", "Ham Luong Bridge"], ["bridge", "Co Chien Bridge"]],
      tip: "The Ben Tre stretch is busy on public holidays.",
    },
  },
};

export const zoneGuide = (code: string, lang: Locale): Guide | undefined => GUIDES[code]?.[lang];
