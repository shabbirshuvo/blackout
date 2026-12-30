import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { start as startAccount, type Account as AccountData } from '../account/account.ts'
import { count, sendCounts } from '../account/count.ts'
import { applySettings, NONE } from '../account/settings.ts'
import { EngineClient, EngineError } from '../engine/client.ts'
import type { Cleaned } from '../engine/engine.ts'
import type { DocumentInfo, Finding } from '../engine/types.ts'
import { Account } from './Account.tsx'
import { Admin } from './Admin.tsx'
import { accountTexts } from './accountTexts.ts'
import { Done } from './Done.tsx'
import { change, EMPTY, signatureAreas, toArea } from './edits.ts'
import { Landing } from './Landing.tsx'
import { Legal } from './Legal.tsx'
import { PAGES, reveal, type Imprint } from './legal.ts'
import { Results } from './Results.tsx'
import { Review } from './Review.tsx'
import { firstLanguage, keepLanguage, LanguageContext, texts, type Lang } from './texts.ts'
import { Dialog, Top } from './parts.tsx'

type Step = 'load' | 'open' | 'find' | 'clean'
type ErrorName = keyof (typeof texts)['de']['errors']
type State =
  | { at: 'start' }
  | { at: 'busy'; step: Step; share?: number }
  | { at: 'password'; bytes: Uint8Array; wrong: boolean }
  | { at: 'review' }
  | { at: 'done'; cleaned: Cleaned; count: number }

const newEngine = () => new EngineClient()

export function App({ createEngine = newEngine, onLoaded }: { createEngine?: () => EngineClient; onLoaded?: () => Promise<void> }) {
  const [lang, setLangState] = useState<Lang>(firstLanguage), t = texts[lang]
  const [state, setState] = useState<State>({ at: 'start' }), [error, setError] = useState<ErrorName | null>(null)
  const [info, setInfo] = useState<DocumentInfo | null>(null), [findings, setFindings] = useState<Finding[]>([])
  const [history, dispatch] = useReducer(change, EMPTY), [seen, setSeen] = useState<ReadonlySet<number>>(new Set())
  const [times, setTimes] = useState<number[]>([]), [openedAt, setOpenedAt] = useState<number | null>(null)
  const [read, setRead] = useState<number[]>([])
  const [dragging, setDragging] = useState(false)
  const [page, setPage] = useState(() => location.hash)
  const [account, setAccount] = useState<AccountData | null | undefined>(undefined), [registration, setRegistration] = useState(true)
  const [imprint, setImprint] = useState<Imprint | null>(null), [total, setTotal] = useState(0)
  /** The sample letter is not counted, only files that people bring. */
  const isSample = useRef(false)
  const [applied, setApplied] = useState<{ more: number; less: number } | null>(null)
  const engine = useRef<EngineClient | null>(null), run = useRef(0)
  /** Is a document open or waiting? And the download of the files for offline use, which happens once. */
  const busy = useRef(false), offline = useRef<Promise<void> | undefined>(undefined)
  // Asked for once, at the start, so that nothing has to be fetched while a document is open.
  const signedIn = useRef<Promise<AccountData | null>>(Promise.resolve(null))
  const onAccount = useCallback((next: AccountData | null) => { signedIn.current = Promise.resolve(next); setAccount(next) }, [])

  useEffect(() => {
    let gone = false
    count('visits')
    const asked = startAccount()
    signedIn.current = asked.then((s) => s.account, () => null)
    void asked.then((s) => { if (!gone) { setAccount(s.account); setRegistration(s.registration); setImprint(reveal(s.imprint)); setTotal(s.cleaned ?? 0) } }, () => { if (!gone) setAccount(null) })
    return () => { gone = true }
  }, [])
  useEffect(() => { if (state.at === 'start') void sendCounts() }, [state.at])

  const start = useCallback(() => {
    const e = createEngine()
    e.onRequests = (more) => setTimes((old) => [...old, ...more])
    engine.current = e
    // Never while a document is open: then nothing at all may be downloaded.
    if (onLoaded) e.ready().then(() => { if (!busy.current) offline.current ??= onLoaded() }, () => {})
    return e
  }, [createEngine, onLoaded])

  useEffect(() => {
    // Loading starts when the page is painted, so that a document never has to wait for the network.
    const timer = setTimeout(() => { if (!engine.current) start() }, 200)
    let observer: PerformanceObserver | undefined
    if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('resource')) {
      observer = new PerformanceObserver((list) => {
        const more = list.getEntries().filter((x) => /^https?:/.test(x.name)).map((x) => performance.timeOrigin + x.startTime)
        if (more.length) setTimes((old) => [...old, ...more])
      })
      observer.observe({ type: 'resource', buffered: true })
    }
    return () => { clearTimeout(timer); observer?.disconnect(); engine.current?.close(); engine.current = null }
  }, [start])

  useEffect(() => { document.documentElement.lang = lang; document.title = t.title }, [lang, t])
  useEffect(() => { if (state.at === 'start' || state.at === 'review' || state.at === 'done') window.scrollTo(0, 0) }, [state.at])
  useEffect(() => {
    const go = () => { setPage(location.hash); window.scrollTo(0, 0) }
    addEventListener('hashchange', go)
    return () => removeEventListener('hashchange', go)
  }, [])
  const unsaved = state.at === 'review' && history.past.length > 0
  useEffect(() => {
    if (!unsaved) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', ask)
    return () => removeEventListener('beforeunload', ask)
  }, [unsaved])

  /** Closing throws the worker away, and the document with it. */
  const close = useCallback(() => {
    run.current++
    busy.current = false
    engine.current?.close()
    start()
    setState({ at: 'start' }); setInfo(null); setFindings([]); setSeen(new Set()); setOpenedAt(null); setApplied(null); dispatch({ type: 'reset' })
  }, [start])

  const openFile = useCallback(async (bytes: Uint8Array, password?: string) => {
    const e = engine.current ?? start(), mine = ++run.current, old = () => mine !== run.current
    let loaded = false
    busy.current = true
    setError(null); setState({ at: 'busy', step: 'load' })
    try {
      await e.ready()
      loaded = true
      // The files for offline use may still be on their way. With a very slow connection the document does not wait for all of them.
      await Promise.race([offline.current, new Promise((done) => setTimeout(done, 10_000))])
      if (old()) return
      setOpenedAt(performance.timeOrigin + performance.now()); setState({ at: 'busy', step: 'open' })
      const opened = await e.open(bytes, password, (share) => { if (!old()) setState({ at: 'busy', step: 'open', share }) })
      if (old()) return
      setState({ at: 'busy', step: 'find', share: 0 })
      const found = await e.find((share) => { if (!old()) setState({ at: 'busy', step: 'find', share }) })
      if (old()) return
      const shown = found.findings.filter((f) => f.places.length), settings = (await signedIn.current)?.settings ?? NONE
      const { to, more, less } = await applySettings(settings, shown, (words) => e.search(words, true))
      if (old()) return
      if (!isSample.current) count('opened')
      setApplied(more || less ? { more, less } : null)
      dispatch({ type: 'reset', to }); setSeen(new Set()); setInfo({ ...opened, unreadable: found.unreadable }); setRead(found.read); setFindings(shown); setState({ at: 'review' })
    } catch (problem) {
      if (old()) return
      const code = problem instanceof EngineError ? problem.code : ''
      if (code === 'password') return setState({ at: 'password', bytes, wrong: password !== undefined })
      if (loaded && code !== 'closed' && !isSample.current) count('failed')
      close()
      setError(!loaded ? 'load' : code === 'broken' || code === 'large' ? code : 'failed')
    }
  }, [close, start])

  const take = useCallback(async (file: Blob | undefined, fromUs = false) => {
    if (!file) return
    isSample.current = fromUs
    const bytes = new Uint8Array(await file.arrayBuffer())
    // The mark of a PDF may come a little after the start of the file.
    if (!new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF')) return setError('type')
    await openFile(bytes)
  }, [openFile])

  const sample = useCallback(async () => {
    try {
      const answer = await fetch(`${import.meta.env.BASE_URL}samples/${lang}.pdf`)
      if (!answer.ok) throw new Error()
      await take(await answer.blob(), true)
    } catch { setError('load') }
  }, [lang, take])

  const free = state.at === 'start'
  useEffect(() => {
    const files = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
    const over = (e: DragEvent) => { if (files(e)) { e.preventDefault(); setDragging(free) } }
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setDragging(false) }
    // Without this the browser would open a dropped file and throw the review away.
    const drop = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); setDragging(false); if (free) void take(e.dataTransfer?.files[0]) }
    addEventListener('dragover', over); addEventListener('dragleave', leave); addEventListener('drop', drop)
    return () => { removeEventListener('dragover', over); removeEventListener('dragleave', leave); removeEventListener('drop', drop) }
  }, [free, take])

  const { off, added, boxes } = history.now
  const chosen = useMemo(() => [...findings, ...added].filter((f) => !off.has(f.id)), [findings, added, off])

  const clean = useCallback(async () => {
    const e = engine.current, mine = ++run.current
    if (!e || !info) return
    setError(null); setState({ at: 'busy', step: 'clean' })
    try {
      const cleaned = await e.clean(chosen.filter((f) => f.kind !== 'SIGN').map(({ start, end, kind }) => ({ start, end, kind })), [...signatureAreas(chosen), ...boxes.map((b) => toArea(b, info.pages[b.page].view))])
      if (mine !== run.current) return
      if (!isSample.current) count(cleaned.report.ok ? 'cleaned' : 'refused')
      setState({ at: 'done', cleaned, count: chosen.length + boxes.length })
    } catch { if (mine === run.current) { if (!isSample.current) count('failed'); setError('failed'); setState({ at: 'review' }) } }
  }, [chosen, boxes, info])

  const language = useMemo(() => ({ lang, setLang: (l: Lang) => { keepLanguage(l); setLangState(l) } }), [lang])
  const requests = openedAt === null ? null : times.filter((x) => x > openedAt).length
  const view = (state.at === 'review' || state.at === 'done') && info && engine.current

  return (
    <LanguageContext value={language}>
      <Top requests={requests} onClose={view ? close : undefined} account={state.at === 'start' ? account?.username ?? accountTexts[lang].link : undefined} />
      {error && <p className="alert" role="alert">{t.errors[error]}<button onClick={() => setError(null)} aria-label={t.cancel}>×</button></p>}
      {!view && page === '#results' && <Results />}
      {!view && (page === PAGES.notice || page === PAGES.privacy) && <Legal page={page} imprint={imprint} />}
      {!view && (page === '#account' || (page === '#admin' && account?.role !== 'admin')) && <Account account={account} registration={registration} onAccount={onAccount} />}
      {!view && page === '#admin' && account?.role === 'admin' && <Admin account={account} />}
      {!view && !['#results', '#account', '#admin', PAGES.notice, PAGES.privacy].includes(page) && <Landing total={total} onFile={(f) => void take(f)} onSample={() => void sample()} />}
      {view && state.at === 'review' && <Review engine={view} info={info} applied={applied} read={read} findings={findings} history={history} dispatch={dispatch} seen={seen} setSeen={setSeen} count={chosen.length + boxes.length} onClean={() => void clean()} />}
      {view && state.at === 'done' && <Done engine={view} info={info} cleaned={state.cleaned} count={state.count} onBack={() => setState({ at: 'review' })} onClose={close} />}
      {dragging && <div className="drop" aria-hidden="true"><span>{t.dropHere}</span></div>}
      {state.at === 'busy' && (
        <Dialog label={t.working[state.step]} onCancel={state.step === 'clean' ? undefined : close}>
          <p className="working" role="status">{t.working[state.step]}</p>
          <div className={state.share === undefined ? 'progress waiting' : 'progress'} aria-hidden="true"><i style={{ transform: `scaleX(${state.share ?? 1})` }} /></div>
          {state.step !== 'clean' && <button className="plain" onClick={close}>{t.cancel}</button>}
        </Dialog>
      )}
      {state.at === 'password' && (
        <Dialog label={t.passwordTitle} onCancel={close}>
          <form onSubmit={(e) => { e.preventDefault(); void openFile(state.bytes, String(new FormData(e.currentTarget).get('password'))) }}>
            <h2>{t.passwordTitle}</h2>
            <label htmlFor="password">{t.password}</label>
            <input id="password" name="password" type="password" autoComplete="off" autoFocus required aria-describedby="password-note" />
            {state.wrong && <p role="alert" className="wrong">{t.wrongPassword}</p>}
            <p id="password-note">{t.passwordNote}</p>
            <div className="row"><button className="main">{t.unlock}</button><button type="button" className="plain" onClick={close}>{t.cancel}</button></div>
          </form>
        </Dialog>
      )}
    </LanguageContext>
  )
}
