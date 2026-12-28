import { Banknote, BookOpen, Bot, Car, ClipboardList, FileText, ImageIcon, MessageCircle, MessagesSquare, Route, Send, Settings, Star, Tags, UserSearch, Users, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

export const NAV_ITEMS: NavItem[] = [
  { href: "/admin/don-hang", label: "Đơn đặt xe", icon: ClipboardList },
  { href: "/admin/chat", label: "Chat khách hàng", icon: MessagesSquare },
  { href: "/admin/khach", label: "Tìm khách", icon: UserSearch },
  { href: "/admin/xe-rong", label: "Chuyến tài xế đăng", icon: Route },
  { href: "/admin/thanh-toan", label: "Thanh toán tự động", icon: Banknote },
  { href: "/admin/danh-gia", label: "Đánh giá", icon: Star },
  { href: "/admin/cam-nang", label: "Cẩm nang", icon: BookOpen },
  { href: "/admin/hinh-anh", label: "Hình ảnh", icon: ImageIcon },
  { href: "/admin/tai-xe", label: "Tài xế", icon: Users },
  { href: "/admin/xe", label: "Xe", icon: Car },
  { href: "/admin/bang-gia", label: "Vùng & bảng giá", icon: Tags },
  { href: "/admin/zalo", label: "Zalo OA", icon: MessageCircle },
  { href: "/admin/telegram", label: "Telegram", icon: Send },
  { href: "/admin/ai", label: "AI đặt xe", icon: Bot },
  { href: "/admin/tai-lieu", label: "Tài liệu cho AI", icon: FileText },
  { href: "/admin/cai-dat", label: "Cài đặt", icon: Settings },
];
