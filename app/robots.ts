import type { MetadataRoute } from 'next'

import { SITE_URL } from '@/lib/site-url'

/** Search engines get the public pages; accounts, forms, the admin and the API stay out. The card image is let through
 * for the previews of shared profile links (some apps obey this file) and tells search engines not to index it. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: ['/', '/api/v1/users/*/card'], disallow: ['/admin', '/api/', '/profile', '/login', '/games/new', '/teams/new', '/teams/join/', '/games/*/edit'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
