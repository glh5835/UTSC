/** Reveal the committed course without moving focus or scrolling until the picker closes. */
export function revealPlacedCourse(
  target: Pick<HTMLButtonElement, 'focus' | 'getBoundingClientRect' | 'scrollIntoView'>,
  viewportHeight: number,
  prefersReducedMotion: () => boolean,
) {
  target.focus({ preventScroll: true })
  const rect = target.getBoundingClientRect()
  if (rect.top < 64 || rect.bottom > viewportHeight - 144) {
    target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: prefersReducedMotion() ? 'instant' : 'smooth' })
  }
}
