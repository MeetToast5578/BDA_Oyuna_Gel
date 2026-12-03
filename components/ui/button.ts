import styles from './button.module.css'

export type ButtonVariant =
  | 'primary'
  | 'outlineDark'
  | 'outlinePrimary'
  | 'accent'
  | 'outlineLight'
  | 'white'
  | 'muted'
  | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl'

/** Class names for a button-styled <button> or <Link>. */
export function buttonClass(variant: ButtonVariant, size: ButtonSize = 'md', options: { block?: boolean; className?: string } = {}) {
  // fx-press: the ripple and pour-in fill from components/site/MotionLayer.tsx.
  return ['fx-press', styles.button, styles[variant], styles[size], options.block && styles.block, options.className]
    .filter(Boolean)
    .join(' ')
}
