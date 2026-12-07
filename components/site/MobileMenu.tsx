'use client'

import { useEffect, useId, useRef } from 'react'

import styles from './Header.module.css'

/**
 * The header's menu on narrow screens, where the nav links and account actions don't fit. A modal dialog:
 * the page behind is inert and can't scroll (globals.css), focus stays inside and returns to the button,
 * and Escape closes it. The dialog fills the screen as the dim layer, with the card inside, so a tap
 * outside the card lands on the dialog and only closes it. Its close button lies over the bar's own
 * button, which is inert underneath. Choosing a link or an action closes it too.
 */
export function MobileMenu({ children, badge }: { children: React.ReactNode; badge?: React.ReactNode }) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const pressed = useRef<EventTarget>(null)

  useEffect(() => {
    const close = () => dialog.current?.close()
    // From laptop width up the menu is display:none; left open there, the modal would keep the page inert.
    const wide = window.matchMedia('(min-width: 1024px)')
    wide.addEventListener('change', close)
    // Back/forward changes the page under the menu without a click inside it.
    window.addEventListener('popstate', close)
    return () => {
      wide.removeEventListener('change', close)
      window.removeEventListener('popstate', close)
    }
  }, [])

  return (
    <>
      <button
        type="button"
        className={styles.menuButton}
        aria-haspopup="dialog"
        aria-controls={id}
        onClick={() => dialog.current?.showModal()}
      >
        <span className="visually-hidden">Menyunu aç</span>
        <span className={styles.menuIcon} aria-hidden="true">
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
        onPointerDown={(event) => {
          pressed.current = event.target
        }}
        onClick={(event) => {
          const target = event.target as Element
          // Press and release both on the dim layer: a text selection dragged out of the card must not close it.
          const outside = target === event.currentTarget && pressed.current === target
          if (outside || target.closest('a, button')) event.currentTarget.close()
        }}
      >
        <button type="button" className={styles.menuClose} aria-label="Menyunu bağla">
          <span className={styles.menuIcon} data-open aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </button>
        <div className={styles.menuCard}>{children}</div>
      </dialog>
    </>
  )
}
