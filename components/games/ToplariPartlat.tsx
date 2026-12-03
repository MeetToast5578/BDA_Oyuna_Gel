'use client'

import { useEffect, useRef, useState } from 'react'

import { buttonClass } from '@/components/ui/button'

import styles from './ToplariPartlat.module.css'

/**
 * The 404 page's mini-game. It runs entirely in the browser, as static files from public/toplari-partlat
 * (built by scripts/toplari-partlat). Until the visitor presses the button, the page carries only this button:
 * no frame, so none of the game's files are requested.
 */
export function ToplariPartlat() {
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
  }, [open])

  return (
    <>
      <button type="button" className={buttonClass('outlinePrimary', 'md')} onClick={() => setOpen(true)}>
        Oyna: Topları partlat
      </button>
      {/* Unmounted on close, so the game stops (no animation loop, no sound) and the next play starts fresh. */}
      {open && (
        <dialog ref={dialog} className={styles.dialog} aria-label="Topları partlat" onClose={() => setOpen(false)}>
          <button type="button" className={buttonClass('outlineLight', 'sm', { className: styles.close })} onClick={() => dialog.current?.close()}>
            Bağla
          </button>
          <iframe className={styles.frame} src="/toplari-partlat/index.html" title="Topları partlat" />
        </dialog>
      )}
    </>
  )
}
