import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { DataVersionProvider } from '../src/data/DataVersionContext'
import { LanguageProvider } from '../src/i18n/LanguageContext'
import en from '../src/i18n/en'
import { DesktopHome } from '../src/features/overview/DesktopHome'

vi.mock('../src/features/market/useMarketBundle',()=>({
  useMarketBundle:()=>({phase:{phase:'error'},stale:null,reload:()=>{}}),
}))
const file=(path:string)=>readFileSync(new URL('../src/'+path,import.meta.url),'utf8')
function render(path='/',market: Parameters<typeof DesktopHome>[0]['market']={phase:'error',bundle:null}) {
  return renderToStaticMarkup(createElement(MemoryRouter,{initialEntries:[path]},
    createElement(DataVersionProvider,{children:createElement(LanguageProvider,{
      children:createElement(DesktopHome,{market,demo:true}),
    })})))
}
describe('desktop homepage boundary and real-source display',()=>{
  it('mounts the established phone homepage only on the existing compact breakpoint; legacy redirects precede it',()=>{
    const overview=file('features/overview/Overview.tsx')
    expect(overview).toContain('const compact = useCompact()')
    expect(overview).toContain('compact ? <><PocketHome examples={examples} /><MarketEntry /></> : <DesktopOverview')
    expect(overview).not.toMatch(/<DigestEntry|<Week\b|digest-frame/)
    expect(overview.indexOf("params.has('job')")).toBeLessThan(overview.indexOf('<DesktopHome'))
    for(const preserved of ['<DatasetStatePanels','<Weekly/>','public.home.scopeTitle','public.home.accounts']) {
      expect(overview).toContain(preserved)
    }
  })
  it('keeps partial and stale notices next to desktop results after the summary cards are removed',()=>{
    const bundle=JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json', import.meta.url),'utf8'))
    bundle.manifest.run_status='partial'
    const html=render('/',{phase:'ok',bundle,stale:true})
    expect(html).toContain(en['market.partialBanner'])
    expect(html).toContain(en['overview.older'])
    expect(html).not.toMatch(/class="ov-week"|href="\/digest|href="\/courses"/)
  })
  it('preserves desktop official source when sample requests fail and exposes all actionable links',()=>{
    const html=render()
    expect(html).toContain('NOC 21211')
    expect(html).toContain('<h3>Data scientists</h3>')
    expect(html).toContain('+25%')
    expect(html).toContain('34.81')
    expect(html).toContain('48.58')
    expect(html).toContain('Data temporarily unavailable')
    expect(html).toContain('/market?view=official')
    expect(html).toContain('/course-map?program=stats-major')
    expect(html).toContain('/planner')
    expect(html).toContain('Skills worth exploring')
    expect(html).toContain('STAB57H3')
    expect(html).toContain('An Introduction to Statistics')
    expect(html).toContain('Fits this direction')
    expect(html).not.toContain('Take a seat')
    expect(html).not.toContain('dh-desk')
    expect(html).toContain('/resources')
    expect(html).toContain('/opportunities')
    expect(html).toContain('Choose a career direction')
    expect(html).toContain('aria-pressed="true"')
  })
  it('labels both mutually exclusive course options and retains the planner link',()=> {
    const html=render('/?homeMajor=statistics&homeYear=1&homeRole=data_scientist')
    expect(html).toContain('CSCA08H3')
    expect(html).toContain('CSCA20H3')
    expect(html).toContain('Choose this course or CSCA20H3, not both')
    expect(html).toContain('Choose this course or CSCA08H3, not both')
    expect(html).toContain('Open course plan')
    const senior=render('/?homeMajor=statistics&homeYear=4&homeRole=data_scientist')
    expect(senior).toContain('Upper-level open electives; not required courses')
    expect(senior).toContain('STAD37H3')
  })
  it('heads the market section with official categories and says which one the chosen role belongs to',()=>{
    const cards=(html:string)=>[...html.matchAll(/class="dh-role-card".*?<strong>(.*?)<\/strong>/g)].map(m=>m[1])
    const pressed=(html:string)=>[...html.matchAll(/aria-pressed="true" class="dh-role-card".*?<strong>(.*?)<\/strong>/g)].map(m=>m[1])
    const engineer=render('/?homeMajor=statistics&homeRole=data_engineer')
    expect(engineer).toContain('<h3>Data scientists</h3>')
    expect(engineer).toContain('Your choice, Data Engineer, belongs to this category.')
    expect(engineer).toContain('Includes: Data Scientist, Data Engineer')
    expect(pressed(engineer)).toEqual(['Data scientists'])
    expect(cards(engineer)).toEqual(cards(render('/?homeMajor=statistics&homeRole=data_scientist')))
    expect(new Set(cards(engineer)).size).toBe(5)
    const support=render('/?homeMajor=statistics&homeRole=it_support')
    expect(cards(support)).toHaveLength(5)
    expect(cards(support).at(-1)).toBe('User support technicians')
    const empty=render('/?homeMajor=&homeYear=&homeRole=')
    expect(empty).not.toContain('Your choice,')
    expect(empty).not.toContain('Your direction')
    expect(empty).toContain('Undecided career')
  })
  it('lets a category card change only the market section',()=>{
    const source=file('features/overview/DesktopHome.tsx')
    expect(source).toContain('onClick={()=>setShown(noc)}')
    expect(source.match(/update\(SELECT_ROLE/g)).toHaveLength(1)
  })
  it('uses the accepted section entry, reduced-motion gate and desktop-scoped style, without adding history entries',()=>{
    const css=file('features/overview/desktopHome.css')
    expect(css).toContain('@media (min-width:821px)')
    expect(css).toContain('.site .site-main:has(.overview.desktop-overview)')
    expect(css).toContain('@media (prefers-reduced-motion:no-preference)')
    expect(css).toContain('animation:result-enter 190ms ease-out')
    expect(css).toContain('grid-template-columns:repeat(3,minmax(0,1fr))')
    expect(css).toContain('@media (max-width:1050px)')
    expect(css).toContain('.dh-action:nth-child(3) { grid-column:3; margin-top:-112px; }')
    expect(css).not.toContain('.dh-action-grid .dh-action:last-child')
    expect(file('features/overview/DesktopHome.tsx')).toContain('setParams(next,{replace:true})')
    expect(file('features/overview/DesktopHome.tsx')).toContain('marketReturnFocus.remember')
  })
})
