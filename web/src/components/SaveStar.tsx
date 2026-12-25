import { useEffect, useRef } from 'react'
import './feedback.css'

export function SaveStar({ saved, initiated = true }: { saved: boolean; initiated?: boolean }) {
  const previous = useRef(saved)
  const star = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const changed = previous.current !== saved
    previous.current = saved
    if (!changed || !saved || !initiated || !star.current?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const animation = star.current.animate([
      { offset: 0, transform: 'scale(1.26,.69)', easing: 'ease-out' },
      { offset: 285/910, transform: 'translateY(-49px) scale(.96,1.06) rotate(-12deg)', easing: 'ease-in' },
      { offset: 570/910, transform: 'scale(1.19,.78)', easing: 'ease-out' },
      { offset: 685/910, transform: 'translateY(-10px) scale(.98,1.04)', easing: 'ease-in' },
      { offset: 800/910, transform: 'scale(1.07,.94)', easing: 'ease-out' },
      { offset: 1, transform: 'none' },
    ], 910)
    return () => animation.cancel()
  }, [saved, initiated])
  return <svg ref={star} className="save-star" width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"
    data-saved={saved} fill={saved ? '#ffca38' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
    <path d="M12 2.3 15 8.4 21.9 9.5 17 14.3 18.1 21 12 17.8 5.9 21 7 14.3 2.1 9.5 9 8.4Z"/>
  </svg>
}
