import type { MetadataRoute } from "next";

const BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.APP_URL ||
  "https://www.elganador.com.co"
).replace(/\/$/, "");

const MAINTENANCE_ENABLED = process.env.MAINTENANCE_MODE !== "false";

export default function sitemap(): MetadataRoute.Sitemap {
  // En modo mantenimiento, no exponer páginas al buscador
  if (MAINTENANCE_ENABLED) {
    return [];
  }

  // Al abrir al público, exponer ÚNICAMENTE la URL principal para que Google muestre 1 solo link limpio y oficial
  return [
    {
      url: `${BASE_URL}/`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
  ];
}
