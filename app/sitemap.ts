import type { MetadataRoute } from "next";

const BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.APP_URL ||
  "https://www.elganador.com.co"
).replace(/\/$/, "");

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const routes: Array<{
    path: string;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
    priority: number;
  }> = [
    { path: "", changeFrequency: "daily", priority: 1.0 },
    { path: "/sorteo-en-vivo", changeFrequency: "daily", priority: 0.9 },
    { path: "/todos-los-sorteos", changeFrequency: "daily", priority: 0.9 },
    { path: "/subir-rifa", changeFrequency: "weekly", priority: 0.8 },
    { path: "/empresario", changeFrequency: "weekly", priority: 0.8 },
    { path: "/verificar", changeFrequency: "weekly", priority: 0.8 },
    { path: "/certificado-matematico", changeFrequency: "monthly", priority: 0.7 },
    { path: "/novedades", changeFrequency: "weekly", priority: 0.7 },
    { path: "/publicidad", changeFrequency: "monthly", priority: 0.6 },
    { path: "/terminos", changeFrequency: "yearly", priority: 0.4 },
    { path: "/privacidad", changeFrequency: "yearly", priority: 0.4 },
  ];

  return routes.map((r) => ({
    url: `${BASE_URL}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));
}
