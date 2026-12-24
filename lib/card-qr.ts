import QRCode from 'qrcode'

import { SITE_URL } from '@/lib/site-url'

/** The QR code on a player card, opening their profile. */
export const cardQr = (userId: string | number) => QRCode.toDataURL(`${SITE_URL}/users/${userId}`, { margin: 1, width: 360, color: { dark: '#14102e', light: '#ffffff' } })
