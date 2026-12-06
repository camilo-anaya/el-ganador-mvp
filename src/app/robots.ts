import type { MetadataRoute } from "next";

const BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.APP_URL ||
  "https://www.elganador.com.co"
).replace(/\/$/, "");

const MAINTENANCE_ENABLED = process.env.MAINTENANCE_MODE !== "false";

export default function robots(): MetadataRoute.Robots {
  if (MAINTENANCE_ENABLED) {
    // Bloquear rastreo e indexación en Google mientras la plataforma esté en modo mantenimiento privado
    return {
      rules: [
        {
          userAgent: "*",
          disallow: "/",
        },
      ],
    };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/admin", "/admin/", "/auth/", "/pago/", "/mantenimiento"],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
