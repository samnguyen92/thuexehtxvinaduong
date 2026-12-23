import type { ImageRatio } from "@/lib/ai/openrouter";

/** Giá đo thực tế (Nano Banana) hoặc theo bảng giá OpenAI mức medium. */
export const IMAGE_MODELS = [
  { value: "openai/gpt-5.4-image-2", label: "GPT-5.4 Image 2 (rẻ hơn, khoảng 0,04 USD)", cost: "0,04" },
  { value: "google/gemini-nano-banana-3", label: "Nano Banana 3 (nét hơn, khoảng 0,06 USD)", cost: "0,06" },
] as const;
export const MAX_PROMPT = 2000;
export const RATIOS: { value: ImageRatio; label: string }[] = [
  { value: "16:9", label: "Ngang rộng (đầu trang)" },
  { value: "4:3", label: "Ngang (thẻ điểm đến)" },
  { value: "1:1", label: "Vuông" },
  { value: "3:4", label: "Dọc" },
];

const STYLE = "Ảnh chụp thật, màu tự nhiên, ánh sáng đẹp, chi tiết rõ. Không có chữ, không có logo, không có hình mờ đóng dấu.";
const CAR = "xe 7 chỗ MPV màu trắng đời mới, không có logo hãng, biển số để trống, tay lái bên trái";
const place = (label: string, scene: string) => ({ label, ratio: "4:3" as const, prompt: `${scene} Không có người ở gần. ${STYLE}` });

export const PRESETS: { label: string; ratio: ImageRatio; prompt: string }[] = [
  {
    label: "Ảnh đầu trang",
    ratio: "16:9",
    prompt: `Một ${CAR} chạy trên đường ven biển miền Nam Việt Nam lúc chạng vạng, bật đèn, chạy bên phải đường. Xe nhìn chếch từ phía sau, nằm ở góc dưới bên trái. Một bên là đồi xanh thấp, một bên là biển lặng, trời xanh đậm chuyển dần sang đỏ cam ở chân trời. Nửa bên phải ảnh tối và ít chi tiết để đặt chữ lên. ${STYLE}`,
  },
  {
    label: "Xe 4 chỗ",
    ratio: "4:3",
    prompt: `Một xe sedan 4 chỗ màu trắng đời mới, không có logo hãng, biển số để trống, tay lái bên trái, đỗ trên con đường nhiều cây ở TP.HCM buổi sáng. Nhìn chếch từ phía trước, thấy trọn xe, phía sau hơi mờ. Không có người. ${STYLE}`,
  },
  {
    label: "Xe 7 chỗ",
    ratio: "4:3",
    prompt: `Một ${CAR}, đỗ trên con đường nhiều cây ở TP.HCM buổi sáng. Nhìn chếch từ phía trước, thấy trọn xe, phía sau hơi mờ. Không có người. ${STYLE}`,
  },
  place("Vũng Tàu", "Bờ biển Vũng Tàu nhìn từ trên cao lúc sáng sớm, đường ven biển uốn theo chân núi, nước biển xanh, thành phố phía xa."),
  place("Đà Lạt", "Cao nguyên quanh Đà Lạt lúc sáng sớm, rừng thông ba lá trên đồi, sương mỏng trong thung lũng, con đường nhựa hai làn uốn lượn, nắng vàng nhạt."),
  place("Cần Giờ", "Rừng ngập mặn Cần Giờ nhìn từ trên cao, sông rạch uốn khúc giữa màu xanh dày, nắng chiều."),
  place("Cần Thơ", "Chợ nổi trên sông Cần Thơ lúc rạng đông, vài ghe gỗ chở đầy trái cây, mặt nước ánh vàng."),
  place("Phan Thiết", "Đồi cát vàng Mũi Né lúc sáng sớm, vân cát rõ, phía xa thấy biển xanh."),
  place("Trà Vinh", "Đồng lúa xanh ở Trà Vinh với hàng cây thốt nốt, xa xa có mái chùa Khmer, nắng chiều."),
];
