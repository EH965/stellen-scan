import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lebenslauf und Anschreiben werden über Server-Aktionen hochgeladen (bis 5 MB je Datei)
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;
