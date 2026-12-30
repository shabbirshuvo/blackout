import { ChevronDown, ChevronUp, Eye, Redo2, SquareDashed, Undo2, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction, type SubmitEvent } from 'react'
import type { EngineClient } from '../engine/client.ts'
import { barOf, toShares } from '../engine/text.ts'
import type { DocumentInfo, Finding } from '../engine/types.ts'
import { useAccountTexts } from './Account.tsx'
import { group, mergeHits, type Action, type Group, type History, type OwnBox } from './edits.ts'
import { PageView } from './PageView.tsx'
import { Dialog, pageList } from './parts.tsx'
import { useTexts } from './texts.ts'

const percent = (n: number) => `${n * 100}%`
const place = ({ x1, y1, x2, y2 }: Omit<OwnBox, 'id' | 'page'>) => ({ left: percent(x1), top: percent(y1), width: percent(x2 - x1), height: percent(y2 - y1) })
const inside = (n: number) => Math.min(1, Math.max(0, n))
const ZOOMS = [1, 1.4, 2]
let nextBox = 1

function Check({ on, all, label, onChange }: { on: number; all: number; label: string; onChange: (on: boolean) => void }) {
  return <input type="checkbox" aria-label={label} checked={on === all} ref={(e) => { if (e) e.indeterminate = on > 0 && on < all }} onChange={() => onChange(on < all)} />
}

function List({ groups, off, onSwitch, onShow }: { groups: Group[]; off: ReadonlySet<number>; onSwitch: (ids: number[], on: boolean) => void; onShow: (f: Finding[]) => void }) {
  const t = useTexts()
  return groups.map(({ kind, items }) => {
    const ids = items.flatMap((i) => i.findings.map((f) => f.id)), name = t.kinds[kind]
    return (
      <section key={kind} className="group" aria-label={name}>
        <h2><label><Check on={ids.filter((i) => !off.has(i)).length} all={ids.length} label={t.all(name)} onChange={(on) => onSwitch(ids, on)} />{name}</label></h2>
        <ul>
          {items.map(({ key, text: words, findings }) => {
            const text = kind === 'SIGN' ? t.signature : words
            const own = findings.map((f) => f.id), on = own.filter((i) => !off.has(i)).length
            return (
              <li key={key} className={on ? '' : 'off'}>
                <Check on={on} all={own.length} label={text} onChange={(to) => onSwitch(own, to)} />
                <button onClick={() => onShow(findings)} aria-label={t.show(text)}>{text}</button>
                {own.length > 1 && <span aria-hidden="true">{own.length}×</span>}
              </li>
            )
          })}
        </ul>
      </section>
    )
  })
}

export function Review({ engine, info, applied, read, findings, history, dispatch, seen, setSeen, count, onClean }: {
  engine: EngineClient; info: DocumentInfo; applied: { more: number; less: number } | null; read: number[]; findings: Finding[]; history: History; dispatch: Dispatch<Action>
  seen: ReadonlySet<number>; setSeen: Dispatch<SetStateAction<ReadonlySet<number>>>; count: number; onClean: () => void
}) {
  const t = useTexts(), own = useAccountTexts(), { off, added, boxes } = history.now
  const [drawing, setDrawing] = useState(false), [through, setThrough] = useState(false), [zoom, setZoom] = useState(0), [open, setOpen] = useState(false)
  const [message, setMessage] = useState(''), [asking, setAsking] = useState(false), [active, setActive] = useState<number | null>(null)
  const [draft, setDraft] = useState<OwnBox | null>(null), from = useRef({ x: 0, y: 0 }), turn = useRef<{ key: number; n: number }>({ key: -1, n: 0 })
  const pages = useRef<HTMLElement>(null), focusBox = useRef<number | null>(null)
  const all = useMemo(() => [...findings, ...added], [findings, added]), groups = useMemo(() => group(all), [all])
  const bars = useMemo(() => Map.groupBy(all.flatMap((f) => f.places.map((place, n) => ({ f, n, place }))), (b) => b.place.page), [all])
  const unseen = info.pages.flatMap((_, i) => (seen.has(i) ? [] : [i]))

  const onSeen = useCallback((page: number) => setSeen((old) => (old.has(page) ? old : new Set(old).add(page))), [setSeen])
  const onSwitch = (ids: number[], on: boolean) => dispatch({ type: 'switch', ids, on })

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setDrawing(false); setDraft(null) }
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).matches?.('input:not([type=checkbox])')) return
      const key = e.key.toLowerCase()
      if (key === 'z' || key === 'y') { e.preventDefault(); dispatch({ type: key === 'y' || e.shiftKey ? 'redo' : 'undo' }) }
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  }, [dispatch])

  // A box that was added by keyboard gets the focus, so that the arrow keys work at once.
  useEffect(() => {
    if (focusBox.current === null) return
    const box = pages.current?.querySelector<HTMLElement>(`[data-box="${focusBox.current}"]`)
    focusBox.current = null
    box?.focus({ preventScroll: true }); box?.scrollIntoView({ block: 'center' })
  }, [boxes])

  /** Every press goes on to the next place where the text stands. */
  const onShow = (list: Finding[]) => {
    const key = list[0].id, n = turn.current.key === key ? (turn.current.n + 1) % list.length : 0
    turn.current = { key, n }
    setOpen(false); setActive(list[n].id)
    requestAnimationFrame(() => pages.current?.querySelector(`[data-finding="${list[n].id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }

  const onSearch = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget, words = String(new FormData(form).get('words')).trim()
    if (words.replace(/\s/g, '').length < 2) return setMessage(t.searchShort)
    const hits = await engine.search(words).catch(() => [])
    if (hits.length) { dispatch({ type: 'add', ...mergeHits(hits, all) }); form.reset() }
    setMessage(t.found(hits.length, words))
  }

  const addBox = () => {
    // The page that fills most of the window.
    const middle = innerHeight / 2, sheets = [...(pages.current?.querySelectorAll<HTMLElement>('.sheet') ?? [])]
    const page = Math.max(0, sheets.findIndex((s) => s.getBoundingClientRect().bottom > middle)), r = sheets[page]?.getBoundingClientRect()
    const y = r?.height ? inside((middle - r.top) / r.height) : 0.5, id = nextBox++
    focusBox.current = id
    dispatch({ type: 'box', box: { id, page, x1: 0.35, x2: 0.65, y1: Math.min(y, 0.95), y2: Math.min(y, 0.95) + 0.03 } })
  }

  const onBoxKey = (e: React.KeyboardEvent, box: OwnBox) => {
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return dispatch({ type: 'remove', box: box.id }) }
    const step = 0.005, dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
    if (!dx && !dy) return
    e.preventDefault()
    const moved = { ...box, x2: box.x2 + dx, y2: box.y2 + dy }
    if (!e.shiftKey) { moved.x1 += dx; moved.y1 += dy }
    if (moved.x1 < 0 || moved.y1 < 0 || moved.x2 > 1 || moved.y2 > 1 || moved.x2 - moved.x1 < step || moved.y2 - moved.y1 < step) return
    dispatch({ type: 'box', box: moved })
  }

  const spot = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: inside((e.clientX - r.left) / r.width), y: inside((e.clientY - r.top) / r.height) }
  }
  const stretch = (e: React.PointerEvent, page: number): OwnBox => {
    const { x, y } = spot(e), { x: a, y: b } = from.current
    return { id: 0, page, x1: Math.min(a, x), x2: Math.max(a, x), y1: Math.min(b, y), y2: Math.max(b, y) }
  }

  return (
    <main className={open ? 'review open' : 'review'}>
      <section className={`sheets${through ? ' through' : ''}${drawing ? ' drawing' : ''}`} aria-label={t.pages} ref={pages} style={{ '--zoom': ZOOMS[zoom] } as React.CSSProperties}>
        <p className="hint"><strong>{t.reviewTitle}.</strong> {t.reviewText}</p>
        {info.pages.map((p, i) => (
          <PageView key={i} engine={engine} version="original" page={i} ratio={p.width / p.height} label={t.page(i + 1)} onSeen={onSeen}>
            {bars.get(i)?.map(({ f, n, place: x }) => (
              <span key={`${f.id}-${n}`} data-finding={f.id} aria-hidden="true" title={f.kind === 'SIGN' ? t.signature : f.text.replace(/\s+/g, ' ')} style={place(toShares(p.view, barOf(x)))}
                className={`bar${off.has(f.id) ? ' off' : ''}${active === f.id ? ' active' : ''}`} onClick={() => onSwitch([f.id], off.has(f.id))} />
            ))}
            {boxes.map((b) => b.page === i && (
              <div key={b.id} className="own" data-box={b.id} style={place(b)} tabIndex={0} role="group" aria-label={t.ownBox(i + 1)} aria-describedby="box-help" onKeyDown={(e) => onBoxKey(e, b)}>
                <button onClick={() => dispatch({ type: 'remove', box: b.id })} aria-label={`${t.ownBox(i + 1)}: ${t.remove}`}><X aria-hidden="true" /></button>
              </div>
            ))}
            {draft?.page === i && <span className="own draft" style={place(draft)} />}
            {drawing && (
              <div className="canvas" onPointerDown={(e) => { if (e.button) return; from.current = spot(e); e.currentTarget.setPointerCapture(e.pointerId); setDraft(stretch(e, i)) }}
                onPointerMove={(e) => { if (draft) setDraft(stretch(e, i)) }} onPointerCancel={() => setDraft(null)}
                onPointerUp={(e) => {
                  if (!draft) return
                  const box = stretch(e, i)
                  setDraft(null)
                  // A click without dragging is no box.
                  if (box.x2 - box.x1 > 0.004 && box.y2 - box.y1 > 0.003) dispatch({ type: 'box', box: { ...box, id: nextBox++ } })
                }} />
            )}
          </PageView>
        ))}
      </section>

      <aside className="panel" aria-label={t.list}>
        <div className="body">
          <h1>{t.reviewTitle}</h1>
          <p>{t.reviewText}</p>
          {info.unreadable.length > 0 && <p className="note">{t.scan(pageList(info.unreadable))}</p>}
          {read.length > 0 && <p className="note">{t.readScan(pageList(read))}</p>}
          {info.hidden.length > 0 && <details className="note"><summary>{t.hidden(info.hidden.length)}</summary><ul>{info.hidden.slice(0, 50).map((h, i) => <li key={i}>{h}</li>)}</ul></details>}
          {info.attachments > 0 && <p className="note">{t.attachments(info.attachments)}</p>}
          {applied && <p className="note">{own.applied(applied.more, applied.less)}</p>}
          <div className="tools">
            <button aria-pressed={drawing} onClick={() => { setDrawing(!drawing); setOpen(false) }}><SquareDashed aria-hidden="true" />{t.draw}</button>
            <button aria-pressed={through} onClick={() => setThrough(!through)}><Eye aria-hidden="true" />{t.through}</button>
            <button className="icon" onClick={() => dispatch({ type: 'undo' })} disabled={!history.past.length} aria-label={t.undo} title={t.undo}><Undo2 aria-hidden="true" /></button>
            <button className="icon" onClick={() => dispatch({ type: 'redo' })} disabled={!history.future.length} aria-label={t.redo} title={t.redo}><Redo2 aria-hidden="true" /></button>
            <button className="icon" onClick={() => setZoom(zoom - 1)} disabled={!zoom} aria-label={t.smaller} title={t.smaller}><ZoomOut aria-hidden="true" /></button>
            <button className="icon" onClick={() => setZoom(zoom + 1)} disabled={zoom === ZOOMS.length - 1} aria-label={t.larger} title={t.larger}><ZoomIn aria-hidden="true" /></button>
          </div>
          {drawing && <div className="note"><p>{t.drawHelp}</p><button className="link" onClick={addBox}>{t.addBox}</button></div>}
          <p id="box-help" hidden={!boxes.length} className="small">{t.boxHelp}</p>
          <form className="search" onSubmit={(e) => void onSearch(e)}>
            <label htmlFor="words">{t.search}</label>
            <div><input id="words" name="words" autoComplete="off" spellCheck={false} /><button>{t.searchButton}</button></div>
            <p role="status">{message}</p>
          </form>
          {boxes.length > 0 && <ul className="boxes">{boxes.map((b) => <li key={b.id}>{t.ownBox(b.page + 1)}<button className="link" onClick={() => dispatch({ type: 'remove', box: b.id })} aria-label={`${t.ownBox(b.page + 1)}: ${t.remove}`}>{t.remove}</button></li>)}</ul>}
          {groups.length ? <List groups={groups} off={off} onSwitch={onSwitch} onShow={onShow} /> : <p className="note">{t.none}</p>}
        </div>
        <div className="finish">
          <button className="plain toggle" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}{open ? t.closeList : t.openList}</button>
          <span className="seen">{t.seen(info.pages.length - unseen.length, info.pages.length)}</span>
          <button className="main" onClick={() => (unseen.length ? setAsking(true) : onClean())}>{t.clean(count)}</button>
        </div>
      </aside>

      {asking && (
        <Dialog label={t.unseenTitle} onCancel={() => setAsking(false)}>
          <h2>{t.unseenTitle}</h2>
          <p>{t.unseenText(pageList(unseen))}</p>
          <div className="row">
            <button className="main" onClick={() => { setAsking(false); setTimeout(() => pages.current?.querySelector(`[data-page="${unseen[0]}"]`)?.scrollIntoView(), 0) }}>{t.lookAgain}</button>
            <button className="plain" onClick={() => { setAsking(false); onClean() }}>{t.goOn}</button>
          </div>
        </Dialog>
      )}
    </main>
  )
}
