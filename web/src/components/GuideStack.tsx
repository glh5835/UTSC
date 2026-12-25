import { useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import { useDataVersion } from '../data/DataVersionContext'
import './guideStack.css'

const copy = {
  zh: {
    back: '上一张', next: '下一张',
    cards: [
      ['对比选课方案', '按学期对齐课程，看看每份方案覆盖哪些知识点。', '查看三份示例'],
      ['从技能找课程', '输入工具名或知识点，查看相关课程和校历来源。', '浏览课程'],
      ['关注实践机会', '按技能和日期筛选讲座、工作坊与校园活动。', '探索活动'],
    ],
  },
  en: {
    back: 'Previous card', next: 'Next card',
    cards: [
      ['Compare course plans', 'Line up terms to see how courses and topics differ.', 'Compare examples'],
      ['Find a course', 'Search by tool or topic and check the calendar source.', 'Browse courses'],
      ['Explore events', 'Filter workshops and campus events by skill or date.', 'Find events'],
    ],
  },
  fr: {
    back: 'Carte précédente', next: 'Carte suivante',
    cards: [
      ['Comparer les plans', 'Repérez les différences de cours et de thèmes par trimestre.', 'Voir les exemples'],
      ['Chercher un cours', 'Filtrez par outil ou thème et consultez l’annuaire.', 'Voir les cours'],
      ['Découvrir les activités', 'Trouvez des ateliers et des activités par date ou compétence.', 'Voir les activités'],
    ],
  },
}

function Illustration({ index }: { index: number }) {
  return <svg className="guide-art" viewBox="0 0 292 176" fill="none" aria-hidden="true">
    <circle cx="152" cy="88" r="86" fill="#fff" opacity=".07"/>
    <path d="M4 127C45 155 69 162 115 142S237 58 286 88" stroke="#fff" strokeWidth="2" strokeDasharray="5 6" opacity=".6"/>
    <g transform="rotate(10 169 87)">
      <rect x="104" y="25" width="135" height="125" rx="16" fill="#b2ebed"/>
      <rect x="119" y="43" width="101" height="12" rx="6" fill="#4a9ab6"/>
    </g>
    <g transform="rotate(-8 135 97)">
      <rect x="58" y="39" width="141" height="121" rx="16" fill="#10256d" opacity=".24"/>
      <rect x="58" y="32" width="141" height="121" rx="16" fill="#f5faff"/>
      {index === 0 ? <>
        <path d="M58 49q0-17 17-17h107q17 0 17 17v15H58" fill="#91c5ff"/>
        <path d="M86 25v18m85-18v18" stroke="#f5faff" strokeWidth="9" strokeLinecap="round"/>
        {[0,1,2].map(i => <g key={i} transform={'translate(0 '+ (76+i*24) +')'}>
          <rect x="73" width="29" height="15" rx="5" fill={i===1?'#4275d9':'#d5e6ff'}/>
          <rect x="114" width="29" height="15" rx="5" fill={i===0?'#6fcdbe':'#d5e6ff'}/>
          <rect x="155" width="29" height="15" rx="5" fill={i===2?'#ffb042':'#d5e6ff'}/>
        </g>)}
      </> : index === 1 ? <>
        <path d="M78 58h91M78 75h60M78 93h73M78 111h64" stroke="#9b8de7" strokeWidth="9" strokeLinecap="round"/>
        <circle cx="168" cy="104" r="26" fill="#d9faff" fillOpacity=".75" stroke="#5248ac" strokeWidth="8"/>
        <path d="m187 123 24 25" stroke="#5248ac" strokeWidth="11" strokeLinecap="round"/>
      </> : <>
        <path d="M78 86v22h18l70 18V63L96 86Z" fill="#49ac9f"/>
        <path d="m95 108 6 20h15l-5-16M166 61v67" stroke="#1f706c" strokeWidth="8" strokeLinecap="round"/>
        <path d="m178 78 11-5m-11 22h13m-14 15 10 6" stroke="#ffaf31" strokeWidth="5" strokeLinecap="round"/>
      </>}
    </g>
    <path fill="#ffe377" d="m238 22 5 13 13 5-13 5-5 13-5-13-13-5 13-5zM32 69l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/>
  </svg>
}

const placement = (level: number) => 'translateY(' + 22 * level + 'px) scaleX(' + (1 - .055 * level) + ')'

export function GuideStack({ examples }: { examples: boolean }) {
  const { lang, t } = useLanguage()
  const { config } = useDataVersion()
  const m = copy[lang]
  const [current, setCurrent] = useState(0)
  const deck = useRef<HTMLDivElement>(null)
  const start = useRef<{ id: number; x: number; y: number } | null>(null)
  const sample = examples && config.mode === 'demo'
  const links = [sample ? '/planner?example=compare' : '/planner', '/courses', '/opportunities']
  function turn(step: 1 | -1) {
    const next = (current + step + 3) % 3
    setCurrent(next)
    if (!deck.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    for (const [index, card] of Array.from(deck.current.children).entries()) {
      if (!card.animate) continue
      for (const anim of card.getAnimations()) anim.cancel()
      const before = (index - current + 3) % 3
      const after = (index - next + 3) % 3
      const first = { transform: placement(before), zIndex: 3 - before }
      const last = { transform: placement(after), zIndex: 3 - after }
      const middle = Math.abs(before - after) === 2
        ? [{ offset: .37, transform: 'translateX(-106%) rotate(-9deg)', zIndex: first.zIndex },
          { offset: .39, transform: 'translateX(-106%) rotate(-9deg)', zIndex: last.zIndex }]
        : [{ offset: .54, transform: placement(after) + (after === 0 ? ' translateY(-4px) scaleX(1.012)' : ''), zIndex: last.zIndex }]
      card.animate([first, ...middle, last], { duration: 1420, easing: 'cubic-bezier(.28,.68,.31,1)' })
    }
  }
  function end(e: PointerEvent) {
    const from = start.current
    start.current = null
    if (!from || from.id !== e.pointerId) return
    const dx = e.clientX - from.x
    if (Math.abs(dx) > 44 && Math.abs(dx) > 1.4 * Math.abs(e.clientY - from.y)) turn(dx < 0 ? 1 : -1)
  }
  return <section className="guide-stack" aria-label={t('pocket.brand')}>
    <h1 className="guide-brand">UTSC <span>{t('pocket.brand')}</span></h1>
    <div className="guide-deck" ref={deck} onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('a,button')) return
      start.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
      e.currentTarget.setPointerCapture(e.pointerId)
    }} onPointerUp={end} onPointerCancel={() => { start.current = null }}>
      {m.cards.map(([title, description, label], i) => {
        const depth = (i - current + 3) % 3
        return <article key={i} inert={depth !== 0} aria-hidden={depth !== 0}
          style={{ zIndex: 3 - depth, transform: placement(depth) }}>
          <Illustration index={i} />
          <h2>{i === 0 && !sample ? t('plan.title') : title}</h2>
          <p>{description}</p>
          <Link to={links[i]}>{!i && !sample ? t('plan.title') : label} <span aria-hidden="true">→</span></Link>
        </article>
      })}
    </div>
    <div className="guide-controls">
      <button type="button" onClick={() => turn(-1)} aria-label={m.back}>‹</button>
      <span role="status" aria-label={m.cards[current][0]}>{current + 1} / 3</span>
      <button type="button" onClick={() => turn(1)} aria-label={m.next}>›</button>
    </div>
  </section>
}
