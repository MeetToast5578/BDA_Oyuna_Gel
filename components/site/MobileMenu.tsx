'use client'

import { useEffect, useId, useRef, useState } from 'react'

import styles from './Header.module.css'

/**
 * The header's menu on narrow screens, where the nav links and account actions don't fit. A modal dialog:
 * the page behind is inert and can't scroll (globals.css), focus stays inside and returns to the button,
 * and Escape closes it. The bar's button is inert too, so a white copy of it inside the dialog, laid over
 * the original, is the way out. A tap on the dimmed area only closes it. Choosing a link or an action inside it
 * closes it too, since an in-app navigation doesn't reload the page.
 */
export function MobileMenu({ children, badge }: { children: React.ReactNode; badge?: React.ReactNode }) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const pressedOverlay = useRef(false)
  const placeMenu = useRef<() => void>(() => {})
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const close = () => element.close()
    // Keeps the close button exactly over the bar's button, also after a rotation.
    const place = () => {
      const { top, left } = button.current!.getBoundingClientRect()
      element.style.setProperty('--close-top', `${top}px`)
      element.style.setProperty('--close-left', `${left}px`)
    }
    const onResize = () => element.open && place()
    const onClose = () => setOpen(false)
    // The menu is display:none from laptop width up; an open modal there would leave the page inert and unscrollable.
    const wide = window.matchMedia('(min-width: 1024px)')
    const onWide = () => wide.matches && close()
    element.addEventListener('close', onClose)
    window.addEventListener('resize', onResize)
    wide.addEventListener('change', onWide)
    // Back/forward changes the page under an open menu without any click inside it.
    window.addEventListener('popstate', close)
    placeMenu.current = place
    return () => {
      element.removeEventListener('close', onClose)
      window.removeEventListener('resize', onResize)
      wide.removeEventListener('change', onWide)
      window.removeEventListener('popstate', close)
    }
  }, [])

  return (
    <>
      <button
        ref={button}
        type="button"
        className={styles.menuButton}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          placeMenu.current()
          dialog.current?.showModal()
          setOpen(true)
        }}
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
      <dialog
        ref={dialog}
        id={id}
        aria-label="Menyu"
        className={styles.menuPanel}
        // The dialog fills the screen and its card sits inside, so the dimmed area is the dialog itself. Press and
        // release must both land there: a text selection dragged out of the card would otherwise close the menu.
        onPointerDown={(event) => {
          pressedOverlay.current = event.target === dialog.current
        }}
        onClick={(event) => {
          const onOverlay = event.target === dialog.current && pressedOverlay.current
          if (onOverlay || (event.target as Element).closest('a, button')) dialog.current?.close()
        }}
      >
        <button type="button" className={styles.menuClose} aria-label="Menyunu bağla">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <path d="M5 5l14 14M19 5L5 19" />
          </svg>
        </button>
        <div className={styles.menuCard}>{children}</div>
      </dialog>
    </>
  )
}
