import type { Metadata, Viewport } from "next";
import { NativeAppBridge } from "@/components/NativeAppBridge";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { ThemeProvider } from "@/context/ThemeContext";
import PwaInstallBanner from "@/app/components/PwaInstallBanner";
import "./globals.css";
import "./mobile-perf.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://www.elganador.com.co"),
  alternates: {
    canonical: "https://www.elganador.com.co",
  },
  title: {
    default: "El Ganador · Sorteos y Rifas Verificadas en Colombia",
    template: "%s · El Ganador",
  },
  description:
    "Sueña, participa y gana. Marketplace digital de sorteos verificados con auditoría criptográfica SHA-256 y pagos seguros con Wompi en Colombia.",
  robots:
    process.env.MAINTENANCE_MODE !== "false"
      ? {
          index: false,
          follow: false,
          nocache: true,
          googleBot: {
            index: false,
            follow: false,
            noimageindex: true,
          },
        }
      : { index: true, follow: true },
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
      { url: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/app-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/manifest.webmanifest",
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
        {/* Captura temprana de beforeinstallprompt y registro inmediato de Service Worker antes de hidratación React */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  window.__elganadorDeferredInstallPrompt = null;
                  window.addEventListener('beforeinstallprompt', function(e) {
                    e.preventDefault();
                    window.__elganadorDeferredInstallPrompt = e;
                    try { localStorage.removeItem('elganador_pwa_installed'); } catch(_) {}
                    window.dispatchEvent(new Event('elganador:pwa-ready'));
                  });
                  window.addEventListener('appinstalled', function() {
                    window.__elganadorDeferredInstallPrompt = null;
                    try { localStorage.setItem('elganador_pwa_installed', '1'); } catch(_) {}
                    window.dispatchEvent(new Event('elganador:pwa-installed'));
                  });
                  if ('serviceWorker' in navigator && !window.Capacitor) {
                    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function() {});
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
        {/* Script anti-parpadeo inmediato sincronizado con el tema nativo del dispositivo */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  try { localStorage.removeItem('elganador_theme_preference'); } catch(_) {}
                  var p = localStorage.getItem('elganador_theme_pref_v2') || 'system';
                  var m = p;
                  if (p !== 'light' && p !== 'dark') {
                    m = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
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
        <ServiceWorkerRegister />
        <NativeAppBridge />
        <PwaInstallBanner />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
