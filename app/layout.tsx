import type { Metadata, Viewport } from "next";
import { NativeAppBridge } from "@/components/NativeAppBridge";
import { ThemeProvider } from "@/context/ThemeContext";
import PwaInstallBanner from "@/app/components/PwaInstallBanner";
import "./globals.css";

export const metadata: Metadata = {
  title: "El Ganador",
  description: "Marketplace digital de sorteos y rifas online",
  applicationName: "El Ganador",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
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
    { media: "(prefers-color-scheme: dark)", color: "#032b1c" },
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
