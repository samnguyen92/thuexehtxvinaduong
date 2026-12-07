import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const sans = Be_Vietnam_Pro({
  variable: "--font-sans",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: {
    default: "Thuê xe đường dài giá rẻ · HTX Vận tải Vinaduong",
    template: "%s · Thuê xe Vinaduong",
  },
  description:
    "Đặt xe 4, 7 chỗ và Limousine 9 chỗ đi Vũng Tàu, Phan Thiết, Đà Lạt, Cần Thơ, Trà Vinh, Cần Giờ. Giá rẻ, tự trả giá, hợp đồng vận tải đầy đủ.",
  icons: { icon: "/brand/logo-256.png", apple: "/brand/icon-192.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${sans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster theme="light" richColors position="top-center" />
      </body>
    </html>
  );
}
