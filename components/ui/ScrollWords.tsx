/**
 * Text split into words that light up one by one as their `data-words` block scrolls past
 * (MotionLayer adds `.lit`). Without JavaScript, or with reduced motion, every word is simply shown.
 */
export function ScrollWords({ text }: { text: string }) {
  const words = text.split(' ')
  return words.map((word, index) => (
    <span key={index}>
      <span className="w">{word}</span>
      {index < words.length - 1 ? ' ' : null}
    </span>
  ))
}
