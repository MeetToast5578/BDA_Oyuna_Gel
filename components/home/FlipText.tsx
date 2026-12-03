'use client'

import { useEffect, useRef } from 'react'

const DIGITS = '0123456789'
const LETTERS = 'ABCDEFGHİJKLMNOPRSTUVXYZƏÖÜŞÇĞ'

/** A random character of the same kind (digit or letter) to flip through before landing on `char`. */
export function flipNoise(char: string, random = Math.random) {
  if (/\d/.test(char)) return DIGITS[Math.floor(random() * DIGITS.length)]
  if (/\p{L}/u.test(char)) {
    const pick = LETTERS[Math.floor(random() * LETTERS.length)]
    return char === char.toLocaleUpperCase('az') ? pick : pick.toLocaleLowerCase('az')
  }
  return char
}

/**
 * Text that clatters into place like a stadium split-flap board each time `play` turns on: every
 * letter and digit flips through two random ones first, left to right. Screen readers get the plain
 * text; the cells are decoration. Shown as-is with reduced motion.
 */
export function FlipText({ text, play }: { text: string; play: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const root = ref.current
    if (!play || !root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const cells = Array.from(root.querySelectorAll<HTMLElement>('[data-c]'))
    let cancelled = false
    const flip = async (cell: HTMLElement, delay: number) => {
      const final = cell.dataset.c ?? ''
      if (flipNoise(final) === final) return
      await new Promise((resolve) => setTimeout(resolve, delay))
      for (const next of [flipNoise(final), flipNoise(final), final]) {
        if (cancelled) return
        await cell.animate([{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(-90deg)' }], { duration: 55, easing: 'ease-in' }).finished
        // data-f, not React's data-c, so React never sees the DOM change under it.
        if (next === final) delete cell.dataset.f
        else cell.dataset.f = next
        await cell.animate([{ transform: 'rotateX(90deg)' }, { transform: 'rotateX(0deg)' }], { duration: 55, easing: 'ease-out' }).finished
      }
    }
    cells.forEach((cell, index) => void flip(cell, index * 28).catch(() => undefined))
    return () => {
      cancelled = true
      cells.forEach((cell) => delete cell.dataset.f)
    }
  }, [play, text])

  return (
    <span ref={ref} className="fx-flip">
      <span className="visually-hidden">{text}</span>
      <span aria-hidden="true">
        {[...text].map((char, index) =>
          char === ' ' ? ' ' : <span key={index} className="fx-flap" data-c={char} />,
        )}
      </span>
    </span>
  )
}
