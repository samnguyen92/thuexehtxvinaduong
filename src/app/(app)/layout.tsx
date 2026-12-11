import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Be_Vietnam_Pro } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "../globals.css";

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
  robots: { index: false, follow: false },
  icons: { icon: "/brand/logo-256.png", apple: "/brand/icon-192.png" },
};

/** Root layout admin và trang tài xế (chỉ tiếng Việt). Trang khách có root layout riêng ở app/[lang]. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" className={`${sans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster theme="light" richColors position="top-center" />
      </body>
    </html>
  );
}
