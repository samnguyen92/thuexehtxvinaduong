import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Trang chuyến tài xế đăng trước đây ở /xe-rong.
  async redirects() {
    return [
      { source: "/xe-rong", destination: "/chuyen-xe", permanent: true },
      { source: "/xe-rong/:id", destination: "/chuyen-xe/:id", permanent: true },
    ];
  },
  serverExternalPackages: ["postgres", "bcryptjs", "@react-pdf/renderer"],
  // Font tiếng Việt cho hợp đồng PDF phải đi kèm hàm serverless.
  outputFileTracingIncludes: { "/[lang]/don/[code]/hop-dong": ["./src/assets/fonts/**"] },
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
