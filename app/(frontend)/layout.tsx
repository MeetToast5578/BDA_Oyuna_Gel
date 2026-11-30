import type { Metadata } from 'next'
import { Onest } from 'next/font/google'
import React, { Suspense, ViewTransition } from 'react'

import { Footer } from '@/components/site/Footer'
import { Analytics } from '@/components/site/Analytics'
import { Header } from '@/components/site/Header'
import { NavigationProgress } from '@/components/site/NavigationProgress'
import { SITE_URL } from '@/lib/site-url'
import './globals.css'

// One family for the whole interface: it draws ə and the other Azerbaijani letters, has Cyrillic for a
// later Russian version, and tabular figures for times and counts.
const onest = Onest({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-onest',
  display: 'swap',
})

export const metadata: Metadata = {
  // Shared previews need absolute image URLs; on a Vercel preview this is the preview's own address.
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'OyunaGəl — Bakıda açıq oyunlar',
    template: '%s · OyunaGəl',
  },
  description:
    'Sevdiyin idmanı seç, meydança tap, oyuna qoşul. Bakı daxilində futbol, tennis və basketbol üzrə açıq oyunlar.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="az" data-scroll-behavior="smooth" className={onest.variable}>
      <body>
        {/* When a newer view transition (a navigation, a section loading) replaces one still running, the
            browser rejects the old one with "Transition was skipped" and nothing handles it. Harmless, so
            it is kept out of the console and error reports; every other error still shows. */}
        <script
          dangerouslySetInnerHTML={{
            __html: "addEventListener('unhandledrejection',function(e){var r=e.reason;if(r&&r.name==='AbortError'&&r.message==='Transition was skipped')e.preventDefault()})",
          }}
        />
        {/* It reads the URL, which a prerender doesn't have; the bar simply starts after hydration. */}
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <a href="#main" className="skip-link">
          Məzmuna keç
        </a>
        <Header />
        {/* Navigations and loading sections crossfade the page body; the header and footer stay put. */}
        <ViewTransition default="page">
          <main id="main" tabIndex={-1}>
            {children}
          </main>
        </ViewTransition>
        <Footer />
        <Suspense fallback={null}><Analytics /></Suspense>
      </body>
    </html>
  )
}
