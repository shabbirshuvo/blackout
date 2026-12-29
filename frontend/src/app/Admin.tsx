import { useCallback, useContext, useEffect, useState } from 'react'
import type { Account } from '../account/account.ts'
import { api } from '../account/api.ts'
import type { CountName } from '../account/count.ts'
import { MODEL_VERSION } from '../engine/version.ts'
import { Page, useAccountTexts, useWork } from './Account.tsx'
import { Dialog } from './parts.tsx'
import { LanguageContext } from './texts.ts'

type Numbers = Record<CountName, number>
type SwitchName = 'registration' | 'counting'
interface Stats { users: number; totals: Numbers; days: ({ day: string } & Numbers)[]; models: ({ model: string; first: string; last: string } & Numbers)[]; switches: Record<SwitchName, boolean> }
interface User { id: number; username: string; role: 'user' | 'admin'; disabled: boolean; created_at: string }
interface Users { items: User[]; total: number }
interface Entry { admin: string; user: string | null; action: string; at: string }
type Asked = { what: 'block' | 'promote' | 'reset' | 'remove'; user: User; run: () => Promise<void> }
const EVENTS: CountName[] = ['visits', 'opened', 'cleaned', 'refused', 'failed'], PAGE = 20

export function Admin({ account }: { account: Account }) {
  const t = useAccountTexts(), { lang } = useContext(LanguageContext), { busy, error, work } = useWork()
  const [stats, setStats] = useState<Stats | null>(null), [users, setUsers] = useState<Users | null>(null), [log, setLog] = useState<Entry[]>([])
  const [search, setSearch] = useState(''), [page, setPage] = useState(1), [asked, setAsked] = useState<Asked | null>(null), [fresh, setFresh] = useState<{ name: string; password: string } | null>(null)
  const number = new Intl.NumberFormat(lang), day = (text: string) => new Date(text).toLocaleDateString(lang, { day: '2-digit', month: '2-digit', year: 'numeric' })

  const load = useCallback(async () => {
    const [s, u, l] = await Promise.all([api<Stats>('/admin/stats'), api<Users>(`/admin/users?${new URLSearchParams({ search, page: String(page) })}`), api<Entry[]>('/admin/log')])
    setStats(s); setUsers(u); setLog(l)
  }, [search, page])
  useEffect(() => { const timer = setTimeout(() => void work(load), 200); return () => clearTimeout(timer) }, [load])

  const change = (user: User, body: object) => async () => { await api(`/admin/users/${user.id}`, 'PATCH', body); await load() }
  const reset = (user: User) => async () => { setFresh({ name: user.username, ...(await api<{ password: string }>(`/admin/users/${user.id}/password`, 'POST')) }); await load() }
  const remove = (user: User) => async () => { await api(`/admin/users/${user.id}`, 'DELETE'); await load() }
  const row = (n: Numbers) => EVENTS.map((e) => <td key={e} data-label={t.events[e]}>{number.format(n[e])}</td>)
  const heads = EVENTS.map((e) => <th key={e} scope="col">{t.events[e]}</th>)

  return (
    <Page title={t.adminTitle} intro={t.adminIntro}>
      <p role="alert" className="wrong inset">{error && t.errors[error]}</p>
      {stats && (
        <section className="white" aria-busy={busy}>
          <dl className="totals">
            <div><dt>{number.format(stats.users)}</dt><dd>{t.accounts}</dd></div>
            {EVENTS.map((e) => <div key={e}><dt>{number.format(stats.totals[e])}</dt><dd>{t.events[e]}</dd></div>)}
          </dl>
          <h2>{t.switchesTitle}</h2>
          <div className="kinds">
            {(Object.keys(t.switches) as SwitchName[]).map((name) => (
              <label key={name}><input type="checkbox" checked={stats.switches[name]} disabled={busy} onChange={(e) => { const on = e.target.checked; void work(async () => { await api(`/admin/switches/${name}`, 'PATCH', { on }); await load() }) }} />{t.switches[name]}</label>
            ))}
          </div>
          <h2>{t.daysTitle}</h2>
          <table><thead><tr><th scope="col">{t.day}</th>{heads}</tr></thead>
            <tbody>{[...stats.days].reverse().map((d) => <tr key={d.day}><th scope="row">{day(d.day)}</th>{row(d)}</tr>)}</tbody></table>
          <h2>{t.modelsTitle}</h2>
          <p>{t.modelsText}</p>
          {stats.models.length ? (
            <table><thead><tr><th scope="col">{t.model}</th><th scope="col">{t.first}</th><th scope="col">{t.last}</th>{heads}</tr></thead>
              <tbody>{stats.models.map((m) => <tr key={m.model}><th scope="row">{m.model}{m.model === MODEL_VERSION && <small>{t.current}</small>}</th><td data-label={t.first}>{day(m.first)}</td><td data-label={t.last}>{day(m.last)}</td>{row(m)}</tr>)}</tbody></table>
          ) : <p>{t.noNumbers}</p>}
        </section>
      )}
      {users && (
        <section>
          <h2>{t.accounts}</h2>
          <div className="field"><label htmlFor="find-user">{t.search}</label><input id="find-user" type="search" maxLength={24} autoComplete="off" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} /></div>
          <table className="users"><thead><tr><th scope="col">{t.name}</th><th scope="col">{t.since}</th><th scope="col">{t.state}</th><th scope="col">{t.actions}</th></tr></thead>
            <tbody>{users.items.map((u) => (
              <tr key={u.id}>
                <th scope="row">{u.username}</th><td data-label={t.since}>{day(u.created_at)}</td>
                <td data-label={t.state}>{u.disabled ? t.blocked : t.active}{u.role === 'admin' && `, ${t.isAdmin}`}</td>
                <td>{u.username !== account.username && (
                  <div className="row" role="group" aria-label={u.username}>
                    {u.disabled ? <button className="link" onClick={() => void work(change(u, { disabled: false }))}>{t.unblock}</button> : <button className="link" onClick={() => setAsked({ what: 'block', user: u, run: change(u, { disabled: true }) })}>{t.block}</button>}
                    {u.role === 'admin' ? <button className="link" onClick={() => void work(change(u, { role: 'user' }))}>{t.demote}</button> : <button className="link" onClick={() => setAsked({ what: 'promote', user: u, run: change(u, { role: 'admin' }) })}>{t.promote}</button>}
                    <button className="link" onClick={() => setAsked({ what: 'reset', user: u, run: reset(u) })}>{t.reset}</button>
                    <button className="link" onClick={() => setAsked({ what: 'remove', user: u, run: remove(u) })}>{t.remove}</button>
                  </div>
                )}</td>
              </tr>
            ))}</tbody></table>
          <div className="row pager">
            <button className="plain" disabled={page === 1} onClick={() => setPage(page - 1)}>{t.earlier}</button>
            <p role="status">{t.count((page - 1) * PAGE + 1, Math.min(page * PAGE, users.total), users.total)}</p>
            <button className="plain" disabled={page * PAGE >= users.total} onClick={() => setPage(page + 1)}>{t.later}</button>
          </div>
        </section>
      )}
      <section className="white">
        <h2>{t.logTitle}</h2>
        {log.length ? <table><thead><tr><th scope="col">{t.when}</th><th scope="col">{t.who}</th><th scope="col">{t.what}</th></tr></thead>
          <tbody>{log.map((l, i) => <tr key={i}><td data-label={t.when}>{new Date(l.at).toLocaleString(lang)}</td><td data-label={t.who}>{l.admin}</td><td data-label={t.what}>{l.user && `${l.user}: `}{l.action}</td></tr>)}</tbody></table> : <p>{t.logEmpty}</p>}
      </section>
      {asked && (
        <Dialog label={t.sure} onCancel={() => setAsked(null)}>
          <h2>{t.sure}</h2><p>{t.ask[asked.what](asked.user.username)}</p>
          <div className="row"><button className="main" onClick={() => { setAsked(null); void work(asked.run) }}>{t.yes}</button><button className="plain" onClick={() => setAsked(null)}>{t.no}</button></div>
        </Dialog>
      )}
      {fresh && (
        <Dialog label={t.reset} onCancel={() => setFresh(null)}>
          <h2>{t.reset}</h2><p>{t.fresh(fresh.name)}</p><p><code className="fresh">{fresh.password}</code></p>
          <button className="main" onClick={() => setFresh(null)}>{t.ok}</button>
        </Dialog>
      )}
    </Page>
  )
}
