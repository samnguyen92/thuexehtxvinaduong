import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Trang chuyến tài xế đăng trước đây ở /xe-rong.
  async redirects() {
    return [
      { source: "/xe-rong", destination: "/chuyen-xe", permanent: true },
      { source: "/xe-rong/:id", destination: "/chuyen-xe/:id", permanent: true },
    ];
  },
  serverExternalPackages: ["postgres", "bcryptjs", "@react-pdf/renderer", "unpdf", "mammoth"],
  // Font tiếng Việt cho hợp đồng PDF phải đi kèm hàm serverless.
  outputFileTracingIncludes: { "/[lang]/don/[code]/hop-dong": ["./src/assets/fonts/**"] },
  // Tải tài liệu cho AI lên (file tối đa 4 MB; Vercel chỉ nhận yêu cầu tới 4,5 MB).
  experimental: { serverActions: { bodySizeLimit: "4.4mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
