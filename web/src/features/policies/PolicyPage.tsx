import { Link } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { CONTACT_EMAIL, POLICIES, POLICIES_UPDATED, POLICY_IDS, POLICY_UI, type PolicyId } from './policyText'
import './policies.css'

const Email = () => <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>

function Text({ children }: { children: string }) {
  const [before, after] = children.split('{email}')
  return after === undefined ? <>{before}</> : <>{before}<Email />{after}</>
}

export function PolicyPage({ id }: { id: PolicyId }) {
  const { lang } = useLanguage()
  const policy = POLICIES[lang][id]
  usePageTitle(policy.title)
  return (
    <article className="policy-page">
      <h1>{policy.title}</h1>
      <p className="note">{POLICY_UI[lang].updated} <time dateTime={POLICIES_UPDATED}>{POLICIES_UPDATED}</time></p>
      <p className="lead"><Text>{policy.intro}</Text></p>
      {policy.sections.map(section => (
        <section key={section.heading}>
          <h2>{section.heading}</h2>
          {section.body.map((block, index) => Array.isArray(block)
            ? <ul key={index}>{block.map(item => <li key={item}>{item}</li>)}</ul>
            : <p key={index}><Text>{block}</Text></p>)}
        </section>
      ))}
    </article>
  )
}

/** The footer line that every page shares. */
export function PolicyLinks() {
  const { lang } = useLanguage()
  return (
    <nav className="policy-links" aria-label={POLICY_UI[lang].nav}>
      {POLICY_IDS.map(id => <Link key={id} to={'/' + id}>{POLICIES[lang][id].link}</Link>)}
      <Email />
    </nav>
  )
}

/** Opens in a new tab, so that the sign-up form keeps what was typed. */
export function SignUpConsent() {
  const { lang } = useLanguage()
  const ui = POLICY_UI[lang]
  const space = lang === 'zh' ? '' : ' '
  const link = (id: PolicyId) => <Link to={'/' + id} target="_blank" rel="noreferrer">{POLICIES[lang][id].title}</Link>
  return <p className="note">{ui.consentBefore}{space}{link('terms')}{ui.consentAnd}{space}{link('privacy')}{ui.consentAfter}</p>
}
