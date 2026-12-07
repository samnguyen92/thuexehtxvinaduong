import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["postgres", "bcryptjs", "@react-pdf/renderer"],
  // Font tiếng Việt cho hợp đồng PDF phải đi kèm hàm serverless.
  outputFileTracingIncludes: { "/don/[code]/hop-dong": ["./src/assets/fonts/**"] },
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
