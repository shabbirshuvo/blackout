import { ArrowLeft } from 'lucide-react'
import { useContext } from 'react'
import { legal, PAGES, type Imprint } from './legal.ts'
import { LanguageContext } from './texts.ts'

export function LegalLinks() {
  const t = legal[useContext(LanguageContext).lang]
  return <nav className="legal-links"><a href={PAGES.notice}>{t.notice}</a><a href={PAGES.privacy}>{t.privacy}</a></nav>
}

export function Legal({ page, imprint }: { page: string; imprint: Imprint | null }) {
  const t = legal[useContext(LanguageContext).lang], privacy = page === PAGES.privacy
  const operator = imprint
    ? <><address>{[imprint.name, ...imprint.address].map((l) => <span key={l}>{l}</span>)}</address>{!privacy && <h2>{t.contact}</h2>}<p>{t.mail}: <a href={`mailto:${imprint.email}`}>{imprint.email}</a></p></>
    : <p role="status">{t.missing}</p>
  return (
    <main className="results legal">
      <section>
        <a className="link back" href="#"><ArrowLeft aria-hidden="true" />{t.back}</a>
        <h1>{privacy ? t.privacyTitle : t.notice}</h1>
        {privacy && <p>{t.updated}</p>}
        <h2>{privacy ? t.responsible : t.by}</h2>
        {operator}
        {(privacy ? t.privacySections(imprint?.hosting ?? '') : t.noticeSections).map(([title, ...parts]) => (
          <div key={title}><h2>{title}</h2>{parts.map((p, i) => typeof p === 'string' ? <p key={i}>{p}</p> : <ul key={i}>{p.map((x) => <li key={x}>{x}</li>)}</ul>)}</div>
        ))}
        <LegalLinks />
      </section>
    </main>
  )
}
