'use client'

import { useEffect, useState } from 'react'

import { buttonClass } from '@/components/ui/button'
import { Icon } from '@/components/ui/Icon'
import styles from './GameDetail.module.css'

/**
 * "Paylaş": the phone's own share sheet where there is one, otherwise the link is copied. The
 * WhatsApp link sits beside it either way, since that is where pickup games fill up.
 */
export function ShareButton({
  title,
  text,
  url,
  sideLinks = [],
}: {
  title: string
  text: string
  url: string
  /** One link per side of the game, which opens the join form on that side. */
  sideLinks?: { label: string; url: string }[]
}) {
  const [status, setStatus] = useState('')
  // After a copy, "Paylaş" briefly turns into a green tick: "Kopyalandı".
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])

  async function share(url: string) {
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url })
      } catch {
        // Closing the share sheet rejects too; there is nothing to report.
      }
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      setStatus('Link kopyalandı')
      setCopied(true)
    } catch {
      setStatus('Linki kopyalamaq alınmadı')
    }
  }

  return (
    <div className={styles.share}>
      <button
        type="button"
        className={buttonClass('primary', 'md', { className: copied ? styles.copied : undefined })}
        onClick={() => share(url)}
      >
        <span className={styles.shareIcon} aria-hidden="true">
          <Icon name="share" size={18} />
          <Icon name="check" size={18} />
        </span>
        {copied ? 'Kopyalandı' : 'Paylaş'}
      </button>
      <a
        className={buttonClass('outlineDark', 'md')}
        href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        <Icon name="chat" size={18} />
        WhatsApp
      </a>
      {sideLinks.length > 0 && <p className={styles.shareLabel}>Komanda linkləri</p>}
      {sideLinks.map((link) => (
        <button key={link.url} type="button" className={styles.sideLink} onClick={() => share(link.url)}>
          {link.label}
        </button>
      ))}
      <p className={styles.shareStatus} aria-live="polite">
        {status}
      </p>
    </div>
  )
}
