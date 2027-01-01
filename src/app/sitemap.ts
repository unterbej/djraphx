import { MetadataRoute } from "next";

// Adressen der neuen Website (seit dem Launch). Mit V3_LIVE=0 wieder die der bisherigen.
const V3_SEITEN = [
  "hochzeits-dj-kaernten", "geburtstags-dj-kaernten", "firmenfeier-dj-kaernten", "club-dj-kaernten",
  "maturaball-dj-kaernten", "zeltfest-dj-kaernten", "ueber-mich", "termine", "faq", "partner",
  "bewertungen", "anfrage", "impressum", "datenschutz", "agb",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const neu = process.env.V3_LIVE !== "0";
  const seiten = neu ? V3_SEITEN : ["hochzeit", "firmenfeier", "weihnachtsfeier", "geburtstag", "maturaball", "zeltfest", "club"];
  return [
    {
      url: "https://www.djraphx.at",
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    ...seiten.map((s) => ({
      url: `https://www.djraphx.at/${s}`,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: ["impressum", "datenschutz", "agb"].includes(s) ? 0.3 : 0.8,
    })),
  ];
}
