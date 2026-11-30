import type { Metadata } from 'next'
import { Onest } from 'next/font/google'

import { Footer } from '@/components/site/Footer'
import { Header } from '@/components/site/Header'
import NotFound from './(frontend)/not-found'
import './(frontend)/globals.css'

// A URL no route matches skips every layout (the site and /admin have separate root layouts), so this
// page brings the site's fonts, styles, header and footer itself. Same text as the in-site 404.
const onest = Onest({ subsets: ['latin', 'latin-ext'], variable: '--font-onest', display: 'swap' })

export const metadata: Metadata = {
  title: 'Səhifə tapılmadı · OyunaGəl',
}

export default function GlobalNotFound() {
  return (
    <html lang="az" className={onest.variable}>
      <body>
        <Header />
        <main id="main" tabIndex={-1}>
          <NotFound />
        </main>
        <Footer />
      </body>
    </html>
  )
}
