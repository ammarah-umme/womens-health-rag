import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  serverExternalPackages: ["cheerio", "fast-xml-parser"],
};

export default nextConfig;
