import type { CSSProperties } from 'react'

/**
 * Button text whose letters roll up one after another on hover, each replaced by itself (CSS in
 * globals.css, `.fx-roll`). Screen readers get the plain text once.
 */
export function RollText({ text }: { text: string }) {
  return (
    <span className="fx-roll">
      <span className="visually-hidden">{text}</span>
      <span aria-hidden="true">
        {[...text].map((char, index) =>
          char === ' ' ? (
            <span key={index} className="fx-roll-space" />
          ) : (
            <span key={index} className="fx-roll-letter" style={{ '--i': index } as CSSProperties}>
              <span>{char}</span>
              <span>{char}</span>
            </span>
          ),
        )}
      </span>
    </span>
  )
}
