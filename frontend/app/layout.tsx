import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import AuthProvider from '@/components/AuthProvider';
import BottomNav from '@/components/layout/BottomNav';
import Footer from '@/components/layout/Footer';
import Header from '@/components/layout/Header';
import Toaster from '@/components/ui/Toaster';
import { SITE } from '@/lib/site';

// Self-hosted variable font: no third-party request, no layout shift (display: swap).
const sans = localFont({ src: './fonts/PlusJakartaSans-Variable.woff2', variable: '--font-sans', display: 'swap', weight: '200 800' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} - ${SITE.tagline}`, template: `%s | ${SITE.name}` },
  description: 'Shop fashion, footwear, accessories and gear with real-time stock and a 5-minute checkout hold.',
  openGraph: { siteName: SITE.name, type: 'website' },
};
export const viewport: Viewport = { themeColor: '#ffffff', width: 'device-width', initialScale: 1 };

// The header renders live catalogue categories. Rendering per request (backed by the Next data cache, see lib/api.ts)
// avoids baking an empty nav into pages built while the backend was unreachable (e.g. inside `docker build`).
export const dynamic = 'force-dynamic';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable}>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded focus:bg-ink focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
        <AuthProvider>
          <Header />
          <main id="main" className="min-h-[60vh] pb-20 md:pb-0">{children}</main>
          <Footer />
          <BottomNav />
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  );
}
