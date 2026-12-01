import type { Metadata, Viewport } from "next";
import { NativeAppBridge } from "@/components/NativeAppBridge";
import { ThemeProvider } from "@/context/ThemeContext";
import PwaInstallBanner from "@/app/components/PwaInstallBanner";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://el-ganador-mvp.vercel.app"),
  title: {
    default: "El Ganador · Sorteos y Rifas Verificadas en Colombia",
    template: "%s · El Ganador",
  },
  description:
    "Sueña, participa y gana. Marketplace digital de sorteos verificados con auditoría criptográfica SHA-256 y pagos seguros con Wompi en Colombia.",
  applicationName: "El Ganador",
  openGraph: {
    type: "website",
    locale: "es_CO",
    url: "/",
    siteName: "El Ganador",
    title: "El Ganador · Sorteos y Rifas Verificadas en Colombia",
    description:
      "Participa en sorteos oficiales con balotas digitales, auditoría criptográfica SHA-256 y pago seguro con Wompi, PSE, Nequi y tarjetas.",
    images: [
      {
        url: "/banner-el-ganador-oficial.jpg",
        width: 1200,
        height: 630,
        alt: "El Ganador — Marketplace de Sorteos Verificados en Colombia",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "El Ganador · Sorteos y Rifas Verificadas en Colombia",
    description:
      "Participa en sorteos oficiales con auditoría SHA-256 y pago seguro con Wompi.",
    images: ["/banner-el-ganador-oficial.jpg"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "El Ganador",
  },
  icons: {
    icon: [
      { url: "/app-icon-192.png?v=6", sizes: "192x192", type: "image/png" },
      { url: "/app-icon-512.png?v=6", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png?v=6",
  },
  manifest: "/manifest.webmanifest?v=6",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        {/* Script oficial de Wompi indispensable para widget checkout */}
        <script src="https://checkout.wompi.co/widget.js" async />
        {/* Script anti-parpadeo inmediato para Modo Claro y Modo Oscuro */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var p = localStorage.getItem('elganador_theme_preference') || 'light';
                  var m = p;
                  if (p === 'system') {
                    m = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
                  }
                  document.documentElement.setAttribute('data-theme', m);
                  document.documentElement.style.colorScheme = m;
                  if (m === 'dark') {
                    document.documentElement.classList.add('dark');
                    document.documentElement.classList.remove('light');
                  } else {
                    document.documentElement.classList.remove('dark');
                    document.documentElement.classList.add('light');
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
      </head>
      <body suppressHydrationWarning>
        <NativeAppBridge />
        <PwaInstallBanner />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
