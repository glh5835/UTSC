import type { MouseEvent } from 'react'

type MenuClick = Pick<MouseEvent, 'button' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'defaultPrevented' | 'preventDefault'>

/**
 * A Surface has its own temporary same-URL history marker. A plain click on
 * the exact current destination is a dismissal, not a router replacement of
 * that marker. The Surface cleanup can then remove it normally.
 *
 * Real navigation (including a changed query) and modified clicks keep the
 * Link's existing behavior. No filtering or route policy is decided here.
 */
export function closeOverlayLink(event: MenuClick, current: string, destination: string, close: () => void) {
  if (current === destination && !event.defaultPrevented && event.button === 0
    && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault()
  }
  close()
}
