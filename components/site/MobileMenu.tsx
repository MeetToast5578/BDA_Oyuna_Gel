'use client'

import { useEffect, useId, useRef, useState } from 'react'

import styles from './Header.module.css'

/**
 * The header's menu on narrow screens, where the nav links and account actions don't fit. Built on
 * the native popover, which handles focus return. Escape and clicking outside are handled here. Choosing a link
 * or an action inside it closes it, since an in-app navigation doesn't reload the page.
 */
export function MobileMenu({ children, badge }: { children: React.ReactNode; badge?: React.ReactNode }) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const element = panel.current
    if (!element) return
    const onToggle = (event: Event) => setOpen((event as ToggleEvent).newState === 'open')
    // popover="manual" has no Escape handling of its own.
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && element.hidePopover()
    element.addEventListener('toggle', onToggle)
    document.addEventListener('keydown', onKey)
    return () => {
      element.removeEventListener('toggle', onToggle)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    <>
      <button
        type="button"
        className={styles.menuButton}
        popoverTarget={id}
        aria-expanded={open}
        aria-controls={id}
      >
        <span className="visually-hidden">{open ? 'Menyunu bağla' : 'Menyunu aç'}</span>
        <span className={styles.menuIcon} data-open={open || undefined} aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        {/* On phones the profile link with its count lives inside the menu, so the button carries it too. */}
        {badge}
      </button>
      <div
        ref={panel}
        id={id}
        popover="manual"
        className={styles.menuPanel}
        onClick={(event) => {
          // "auto" would close on pointerdown and let the click fall through to the page behind. The overlay
          // is the panel itself, so a tap that lands on it (not on the card) only closes the menu.
          if (event.target === panel.current || (event.target as Element).closest('a, button'))
            panel.current?.hidePopover()
        }}
      >
        <div className={styles.menuCard}>
          {/* The bar's button sits under the overlay while the menu is open, so the menu carries its own. */}
          <button type="button" className={styles.menuClose}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
            Bağla
          </button>
          {children}
        </div>
      </div>
    </>
  )
}
