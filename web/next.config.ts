import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lebenslauf und Anschreiben werden über Server-Aktionen hochgeladen (bis 5 MB je Datei)
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  // Titel und Beschreibung immer im <head> ausliefern (nicht nachgestreamt), damit jede Suchmaschine und jede Link-Vorschau sie sieht
  htmlLimitedBots: /.*/,
  // Word-Vorlagen unter Bewerbungsunterlagen: liegen außerhalb von public (Download nur mit Abo)
  outputFileTracingIncludes: { '/api/vorlagen/[datei]': ['./vorlagen/**/*'] },
};

export default nextConfig;
