import { LegalLinks } from './Legal.tsx'
import { FileUp, Gauge, ShieldCheck, WifiOff } from 'lucide-react'
import { Fragment, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { LanguageContext, useTexts } from './texts.ts'

// Between two stars stands what gets a black bar.
const LETTER = {
  de: ['*Sabine Kruse*', '*Lindenstraße 48*', '*04277 Leipzig*', '', 'Kündigung meines Mietvertrags', '',
    'Sehr geehrter Herr *Ostermann*,', 'hiermit kündige ich den Mietvertrag für die Wohnung in der *Lindenstraße 48* fristgerecht zum 28. Februar. Der Vertrag läuft auf mich, *Sabine Kruse*, geboren am *14.08.1987*, und auf meinen Mann *Jonas Kruse*.',
    'Bitte überweisen Sie die Kaution von 1.860,00 Euro auf das Konto *DE89 3704 0044 0532 0130 00*.', 'Die Schlüssel übergibt meine Schwester *Marlene Vogt*. Sie ist unter *0176 5550147* zu erreichen.'],
  en: ['*Helen Whitmore*', '*27 Orchard Lane*', '*Bristol BS6 5QA*', '', 'Notice to end my tenancy', '',
    'Dear Mr *Castleford*,', 'I am giving notice to end the tenancy of the flat at *27 Orchard Lane* on 28 February. The agreement is in my name, *Helen Whitmore*, born on *14 August 1987*, and in the name of my husband, *Thomas Whitmore*.',
    'Please return the deposit of £1,860.00 to the account *GB29 NWBK 6016 1331 9268 19*.', 'My sister, *Margaret Ellis*, will hand over the keys. You can reach her on *07700 900147*.'],
}

function Letter() {
  const { lang } = useContext(LanguageContext)
  let bar = 0
  const line = (text: string): ReactNode[] => text.split('*').map((part, i) => (i % 2 ? <b key={i} style={{ '--n': bar++ } as React.CSSProperties}>{part}</b> : <Fragment key={i}>{part}</Fragment>))
  const lines = LETTER[lang]
  return (
    <div className="letter" aria-hidden="true" key={lang}>
      <address>{lines.slice(0, 3).map((l) => <span key={l}>{line(l)}</span>)}</address>
      <strong>{lines[4]}</strong>
      {lines.slice(6).map((l) => <p key={l}>{line(l)}</p>)}
    </div>
  )
}

function Compare() {
  const t = useTexts(), { lang } = useContext(LanguageContext), [copied, setCopied] = useState<Record<string, boolean>>({})
  const name = lang === 'de' ? 'Jonas Kruse' : 'Thomas Whitmore'
  return (
    <div className="compare">
      {(['covered', 'deleted'] as const).map((which) => (
        <div key={which} className={which}>
          <h3>{t[which]}</h3>
          <p className="slip">{t.holder} <span className="strip" aria-hidden="true">{which === 'covered' ? name : '\u00a0'}</span></p>
          <button className="plain" onClick={() => setCopied({ ...copied, [which]: true })} aria-label={`${t[which]}: ${t.copy}`}>{t.copy}</button>
          <p className="copied" role="status">{copied[which] && <>{t.copied} <strong>{which === 'covered' ? name : t.nothing}</strong></>}</p>
        </div>
      ))}
    </div>
  )
}

function useOfflineReady() {
  const [ready, setReady] = useState(false)
  useEffect(() => { navigator.serviceWorker?.ready.then(() => setReady(true), () => {}) }, [])
  return ready
}

const OPEN = new Set([17, 46, 58, 91])
const PROOF_ICONS = [WifiOff, Gauge, ShieldCheck]

/** A small number would say nothing. */
const SHOWN_FROM = 100

export function Landing({ total, onFile, onSample }: { total: number; onFile: (file: File | undefined) => void; onSample: () => void }) {
  const t = useTexts(), { lang } = useContext(LanguageContext), input = useRef<HTMLInputElement>(null), ready = useOfflineReady()
  return (
    <main className="landing">
      <section className="hero">
        <div className="words">
          <h1>{t.hero}</h1>
          <p>{t.heroText}</p>
          <button className="main big" onClick={() => input.current?.click()}><FileUp aria-hidden="true" />{t.choose}</button>
          <input ref={input} type="file" accept="application/pdf,.pdf" hidden data-testid="file" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
          <span className="or">{t.orDrop}</span>
          <button className="link" onClick={onSample}>{t.sample}</button>
        </div>
        {total >= SHOWN_FROM && <p className="total">{t.total(new Intl.NumberFormat(lang).format(total))}</p>}
        <Letter />
        <small>{t.madeUp}</small>
      </section>

      <section className="cover">
        <div><h2>{t.coverTitle}</h2><p>{t.coverText}</p></div>
        <Compare />
      </section>

      <section className="test">
        <div><h2>{t.testTitle}</h2><p>{t.testText}</p></div>
        <div className="hundred" role="img" aria-label={t.testPicture}>{Array.from({ length: 100 }, (_, i) => <i key={i} className={OPEN.has(i) ? 'open' : ''} />)}</div>
        <dl>{t.numbers.map(([n, what]) => <div key={what}><dt>{n}</dt><dd>{what}</dd></div>)}</dl>
        <p className="weak">{t.testWeak} <a href="#results">{t.testMore}</a></p>
      </section>

      <section className="proof">
        <h2>{t.proofTitle}</h2>
        <ul>{t.proofs.map(([name, text], i) => { const Icon = PROOF_ICONS[i]; return <li key={name}><Icon aria-hidden="true" /><h3>{name}</h3><p>{text}</p></li> })}</ul>
        <p className="offline" role="status" data-ready={ready}>{ready ? t.offlineReady : t.offlineLoading}</p>
      </section>

      <section className="limits">
        <h2>{t.limitsTitle}</h2>
        <ul>{t.limits.map((l) => <li key={l}>{l}</li>)}</ul>
      </section>
      <footer><p>{t.footer}</p><LegalLinks /></footer>
    </main>
  )
}
