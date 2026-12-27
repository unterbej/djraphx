import { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const anlaesse = ["hochzeit", "firmenfeier", "weihnachtsfeier", "geburtstag", "maturaball", "zeltfest", "club"];
  return [
    {
      url: "https://www.djraphx.at",
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    ...anlaesse.map((s) => ({
      url: `https://www.djraphx.at/${s}`,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
