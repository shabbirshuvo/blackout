import { UserRound, X } from 'lucide-react'
import { useContext, useEffect, useRef, type ReactNode } from 'react'
import { LanguageContext, useTexts } from './texts.ts'

/** A window over the page. The browser keeps the focus inside. */
export function Dialog({ label, onCancel, children }: { label: string; onCancel?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; d?.showModal?.(); return () => d?.close?.() }, [])
  return <dialog ref={ref} aria-label={label} onCancel={(e) => { e.preventDefault(); onCancel?.() }}>{children}</dialog>
}

export function Top({ requests, onClose, account }: { requests: number | null; onClose?: () => void; account?: string }) {
  const t = useTexts(), { lang, setLang } = useContext(LanguageContext)
  return (
    <header className="top">
      <a className="logo" href={account ? '#' : undefined}>Blackout</a>
      {requests !== null && <span className={requests ? 'requests some' : 'requests'}>{t.requests(requests)}</span>}
      <div className="languages" role="group" aria-label={t.language}>
        {(['de', 'en'] as const).map((l) => (
          <button key={l} aria-pressed={l === lang} lang={l} onClick={() => setLang(l)}>{l === 'de' ? 'Deutsch' : 'English'}</button>
        ))}
      </div>
      {account && <a className="plain enter-link" href="#account"><UserRound aria-hidden="true" />{account}</a>}
      {onClose && <button className="plain close" onClick={onClose} aria-label={t.close}><X aria-hidden="true" /><span>{t.close}</span></button>}
    </header>
  )
}

/** Pages are counted from 0 in the program and from 1 for people. Long lists are shortened. */
export function pageList(pages: number[]) {
  const names = pages.map((p) => p + 1)
  return names.length > 8 ? names.slice(0, 8).join(', ') + ' …' : names.join(', ')
}
