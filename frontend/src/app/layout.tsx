import type { Metadata, Viewport } from "next";
import "@fortawesome/fontawesome-free/css/all.min.css";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#14a085",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://cuadernofp.web.app"),
  title: "Cuaderno FP",
  description: "Aplicación gratuita para docentes de FP: programación didáctica, seguimiento de clase y evaluación por resultados de aprendizaje y criterios. Tus datos se quedan en tu equipo.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "Cuaderno FP",
    title: "Cuaderno FP",
    description: "Aplicación gratuita para docentes de FP: programación didáctica, seguimiento de clase y evaluación por resultados de aprendizaje y criterios. Tus datos se quedan en tu equipo.",
    url: "/",
    locale: "es_ES",
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Cuaderno FP",
  },
};

import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { Toaster } from "react-hot-toast";
import { GlobalErrorBoundary } from "@/components/GlobalErrorBoundary";
import { PageTransition } from "@/components/layout/PageTransition";
import { PedirClaveModal } from "@/components/features/cifrado/PedirClaveModal";
import { DataSourceTheme } from "@/components/layout/DataSourceTheme";
import { CargaDemoAutomatica } from "@/components/layout/CargaDemoAutomatica";
import { I18nProvider } from "@/i18n/I18nProvider";
import { SkipToContentLink } from "@/components/layout/SkipToContentLink";
import { EtiquetasAuto } from "@/components/layout/EtiquetasAuto";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="font-sans" suppressHydrationWarning>
      <body className="antialiased bg-[var(--background)] text-[var(--foreground)] min-h-screen flex flex-col transition-colors duration-300" suppressHydrationWarning>
        <SkipToContentLink />
        <EtiquetasAuto />
        <I18nProvider>
          <AuthProvider>
            <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={true}>
              <DataSourceTheme />
              <CargaDemoAutomatica />
              <GlobalErrorBoundary>
                <PageTransition>
                  {children}
                </PageTransition>
              </GlobalErrorBoundary>
              <PedirClaveModal />
              <Toaster position="bottom-right" toastOptions={{
                style: { background: 'var(--glass-bg)', color: 'var(--foreground)', backdropFilter: 'blur(12px)', border: '1px solid var(--glass-border)' },
                success: { iconTheme: { primary: '#14a085', secondary: '#fff' } },
                ariaProps: {
                  role: 'status',
                  'aria-live': 'polite',
                }
              }} />
            </ThemeProvider>
          </AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
