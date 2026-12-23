import type { Locale } from "./config";

type Guide = { short?: string; places: string[]; road?: string; fare?: string };

/**
 * Nội dung riêng của từng nơi cho trang tuyến, theo mã vùng. Vùng chưa có ở đây thì trang tuyến bỏ phần này.
 * `fare`: câu thêm về giá của tuyến có nơi này (vd vé phà), hiện cạnh bảng giá và trong hỏi đáp.
 * `road`: đường đi giữa nơi đó và TP.HCM, chỉ hiện khi một đầu tuyến là TP.HCM.
 */
const GUIDES: Record<string, Record<Locale, Guide>> = {
  HCM: {
    vi: { short: "TP.HCM", places: ["Nhà riêng, khách sạn ở các quận", "Sân bay Tân Sơn Nhất", "Bến xe, ga Sài Gòn"] },
    en: { places: ["Homes and hotels across the city", "Tan Son Nhat Airport", "Coach stations and Saigon railway station"] },
  },
  CAN_GIO: {
    vi: {
      places: ["Bãi biển 30/4", "Chợ Hàng Dương", "Trung tâm Cần Thạnh", "Đảo Khỉ, rừng ngập mặn"],
      road: "Xe đi qua Nhà Bè, sang phà Bình Khánh rồi theo đường Rừng Sác ra biển. Cuối tuần và ngày lễ phà thường đông, nên đi sớm.",
      fare: "Giá đã gồm vé phà Bình Khánh.",
    },
    en: {
      places: ["30/4 Beach", "Hang Duong market", "Can Thanh centre", "Monkey Island and the mangrove forest"],
      road: "The route goes through Nha Be, crosses on the Binh Khanh ferry and follows Rung Sac road to the coast. The ferry is busy at weekends and on holidays, so leave early.",
      fare: "The Binh Khanh ferry ticket is included.",
    },
  },
  VUNG_TAU: {
    vi: {
      places: ["Bãi Sau", "Bãi Trước", "Tượng Chúa Kitô Vua", "Khách sạn, villa ở trung tâm"],
      road: "Xe thường đi cao tốc TP.HCM – Long Thành – Dầu Giây rồi rẽ về Vũng Tàu. Chiều thứ Sáu và chiều Chủ nhật hay đông, nên trừ hao thời gian.",
    },
    en: {
      places: ["Back Beach (Bai Sau)", "Front Beach (Bai Truoc)", "Christ the King statue", "Hotels and villas in the centre"],
      road: "Cars usually take the Ho Chi Minh City – Long Thanh – Dau Giay expressway, then turn off for Vung Tau. Friday and Sunday afternoons are busy, so allow extra time.",
    },
  },
  PHAN_THIET: {
    vi: {
      places: ["Trung tâm Phan Thiết", "Resort ở Hàm Tiến, Mũi Né", "Đồi Cát Bay", "Ga Phan Thiết"],
      road: "Gần hết đường là cao tốc: TP.HCM – Long Thành – Dầu Giây rồi Dầu Giây – Phan Thiết. Từ trung tâm Phan Thiết ra Mũi Né thêm khoảng nửa giờ.",
    },
    en: {
      places: ["Phan Thiet centre", "Resorts in Ham Tien and Mui Ne", "Red Sand Dunes", "Phan Thiet railway station"],
      road: "Most of the way is expressway: Ho Chi Minh City – Long Thanh – Dau Giay, then Dau Giay – Phan Thiet. Mui Ne is about half an hour beyond central Phan Thiet.",
    },
  },
  DA_LAT: {
    vi: {
      places: ["Chợ Đà Lạt, hồ Xuân Hương", "Khu hồ Tuyền Lâm", "Khách sạn, homestay trong thành phố"],
      road: "Xe đi cao tốc tới Dầu Giây rồi theo quốc lộ 20, qua đèo Bảo Lộc. Đường đèo nhiều cua, ai dễ say xe nên ngồi ghế trước và nhắn tài xế dừng nghỉ.",
    },
    en: {
      places: ["Da Lat market and Xuan Huong Lake", "Tuyen Lam Lake area", "Hotels and homestays in the city"],
      road: "The route takes the expressway to Dau Giay, then National Road 20 over the Bao Loc pass. The pass has many bends: if you get carsick, sit in front and ask the driver for breaks.",
    },
  },
  CAN_THO: {
    vi: {
      places: ["Bến Ninh Kiều", "Chợ nổi Cái Răng", "Sân bay Cần Thơ", "Khách sạn, nhà riêng ở nội thành"],
      road: "Xe đi cao tốc TP.HCM – Trung Lương – Mỹ Thuận – Cần Thơ rồi qua cầu Cần Thơ. Muốn đi chợ nổi thì nên có mặt từ sáng sớm, chọn giờ đón trong đêm hoặc đi từ hôm trước.",
    },
    en: {
      places: ["Ninh Kieu Wharf", "Cai Rang floating market", "Can Tho Airport", "Hotels and homes in the city"],
      road: "The route follows the Ho Chi Minh City – Trung Luong – My Thuan – Can Tho expressway and crosses Can Tho Bridge. The floating market is best at dawn, so travel overnight or the day before.",
    },
  },
  TRA_VINH: {
    vi: {
      places: ["Trung tâm Trà Vinh", "Ao Bà Om", "Các chùa Khmer", "Nhà riêng ở các xã lân cận"],
      road: "Đường quen thuộc là qua Bến Tre theo quốc lộ 60: cầu Rạch Miễu, cầu Hàm Luông rồi cầu Cổ Chiên. Ngày lễ, tết đoạn qua Bến Tre hay đông.",
    },
    en: {
      places: ["Tra Vinh centre", "Ba Om Pond", "Khmer pagodas", "Homes in nearby communes"],
      road: "The usual route is through Ben Tre on National Road 60, over the Rach Mieu, Ham Luong and Co Chien bridges. The Ben Tre stretch is busy on public holidays.",
    },
  },
};

export const zoneGuide = (code: string, lang: Locale): Guide | undefined => GUIDES[code]?.[lang];
