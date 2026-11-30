'use client'

import { useCallback, useEffect, useRef } from 'react'

import styles from './Header.module.css'

/**
 * The bar's links with one highlight that slides to whichever link is hovered or focused and rests
 * on the current page's link. The links themselves are passed in, so they stay server-rendered.
 */
export function NavIndicator({ children }: { children: React.ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLSpanElement>(null)

  const moveTo = useCallback((link: HTMLElement | null) => {
    const el = pill.current
    if (!el) return
    if (!link) {
      delete el.dataset.on
      return
    }
    // The first placement jumps straight there; only later moves slide.
    const first = el.dataset.on === undefined
    if (first) el.style.transition = 'none'
    el.style.width = `${link.offsetWidth}px`
    el.style.transform = `translateX(${link.offsetLeft}px)`
    el.dataset.on = ''
    if (first) {
      void el.offsetWidth
      el.style.transition = ''
    }
  }, [])

  const rest = useCallback(() => moveTo(wrap.current?.querySelector<HTMLElement>('a[aria-current="page"]') ?? null), [moveTo])

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    rest()
    // aria-current moves when the page changes (NavLink) and only appears after hydration; widths
    // change when the font loads. Both re-place the highlight, so no pathname is read here.
    const mutations = new MutationObserver(rest)
    mutations.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current'] })
    const sizes = new ResizeObserver(rest)
    sizes.observe(el)
    return () => {
      mutations.disconnect()
      sizes.disconnect()
    }
  }, [rest])

  const follow = (event: React.SyntheticEvent) => {
    const link = (event.target as Element).closest<HTMLElement>('a')
    if (link && wrap.current?.contains(link)) moveTo(link)
  }

  return (
    <div ref={wrap} className={styles.linksWrap} onPointerOver={follow} onFocus={follow} onPointerLeave={rest} onBlur={rest}>
      <span ref={pill} className={styles.indicator} aria-hidden="true" />
      {children}
    </div>
  )
}
