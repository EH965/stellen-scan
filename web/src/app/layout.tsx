import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from '@/lib/site';
import { Analytics } from '@vercel/analytics/next';

const inter = Inter({ variable: '--font-inter', subsets: ['latin'], display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  alternates: { canonical: '/' },
  openGraph: { type: 'website', locale: 'de_DE', siteName: SITE_NAME, url: '/', title: SITE_TITLE, description: SITE_DESCRIPTION },
  twitter: { card: 'summary_large_image', title: SITE_TITLE, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false, address: false, email: false },
};

export const viewport: Viewport = { themeColor: '#0a1428' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="de" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* Markiert, dass JavaScript läuft: erst dann blendet die Startseite Abschnitte beim Scrollen ein */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        {process.env.VERCEL_ENV === 'production' && <>
          <script dangerouslySetInnerHTML={{ __html: `window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};window.va('beforeSend',function(event){var url=new URL(event.url,location.origin);if(/^\\/(dashboard|onboarding|auth)(\\/|$)/.test(url.pathname))return null;url.hash='';for(var key of Array.from(url.searchParams.keys()))if(!/^utm_(source|medium|campaign|content|term)$/.test(key))url.searchParams.delete(key);return {...event,url:url.toString()}});` }} />
          <script defer src="/_vercel/insights/script.js" />
        </>}
      </head>
      <body className={`${inter.variable} flex min-h-screen flex-col font-sans`}>
        <Header />
        <main className="flex-grow">{children}</main>
        <Footer />
        <Analytics />
      </body>
    </html>
  );
}
