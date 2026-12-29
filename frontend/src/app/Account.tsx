import { ArrowLeft, Lock } from 'lucide-react'
import { useContext, useId, useState, type ReactNode, type SubmitEvent } from 'react'
import { changePassword, deleteAccount, register, save, signIn, signOut, start, type Account as Data } from '../account/account.ts'
import { ApiError } from '../account/api.ts'
import { TooLong } from '../account/crypto.ts'
import { KINDS, toWords, type Settings } from '../account/settings.ts'
import { accountTexts } from './accountTexts.ts'
import { LanguageContext, useTexts } from './texts.ts'

type Message = keyof (typeof accountTexts)['de']['errors']
export const useAccountTexts = () => accountTexts[useContext(LanguageContext).lang]
export const messageOf = (problem: unknown): Message => {
  const code = problem instanceof TooLong ? 'too_long' : problem instanceof ApiError ? problem.code : ''
  return code in accountTexts.de.errors ? (code as Message) : 'unknown'
}

/** One request at a time. Says what went wrong. */
export function useWork() {
  const [busy, setBusy] = useState(false), [error, setError] = useState<Message | null>(null)
  const work = async (task: () => Promise<void>) => {
    if (busy) return
    setBusy(true); setError(null)
    try { await task() } catch (problem) { setError(messageOf(problem)) } finally { setBusy(false) }
  }
  return { busy, error, setError, work }
}

export function Field({ label, help, ...input }: { label: string; help?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-describedby={help ? id + 'h' : undefined} required {...input} />
      {help && <p id={id + 'h'} className="small">{help}</p>}
    </div>
  )
}
const Wrong = ({ error }: { error: Message | null }) => { const t = useAccountTexts(); return <p role="alert" className="wrong">{error && t.errors[error]}</p> }
const values = (e: SubmitEvent<HTMLFormElement>) => { e.preventDefault(); const d = new FormData(e.currentTarget); return (name: string) => String(d.get(name) ?? '') }

export function Page({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  const t = useAccountTexts()
  return (
    <main className="results account">
      <section>
        <a className="link back" href="#"><ArrowLeft aria-hidden="true" />{t.back}</a>
        <h1>{title}</h1>
        {intro && <p className="intro">{intro}</p>}
      </section>
      {children}
    </main>
  )
}

function Enter({ registration, onAccount }: { registration: boolean; onAccount: (a: Data) => void }) {
  const t = useAccountTexts(), [creating, setCreating] = useState(false), { busy, error, setError, work } = useWork()
  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    const get = values(e)
    if (creating && get('password') !== get('repeat')) return setError('different')
    void work(async () => onAccount(await (creating ? register : signIn)(get('username').trim(), get('password'))))
  }
  return (
    <section className="white enter">
      <form onSubmit={submit} key={String(creating)}>
        <div className="tabs" role="group">
          {[false, true].map((c) => <button type="button" key={String(c)} aria-pressed={creating === c} onClick={() => { setCreating(c); setError(null) }}>{c ? t.register : t.login}</button>)}
        </div>
        {creating && !registration ? <p>{t.closed}</p> : (
          <>
            <Field label={t.name} name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} minLength={3} maxLength={24} pattern="[A-Za-z0-9_\-]+" help={creating ? t.nameHelp : undefined} />
            <Field label={t.password} name="password" type="password" autoComplete={creating ? 'new-password' : 'current-password'} minLength={creating ? 10 : undefined} help={creating ? t.passwordHelp : undefined} />
            {creating && <Field label={t.repeat} name="repeat" type="password" autoComplete="new-password" />}
            <Wrong error={error} />
            <button className="main" disabled={busy}>{busy ? t.waiting : creating ? t.register : t.login}</button>
          </>
        )}
      </form>
      <ul className="lines">{t.points.map((p) => <li key={p}>{p}</li>)}</ul>
    </section>
  )
}

function Lists({ account, onAccount }: { account: Data; onAccount: (a: Data | null) => void }) {
  const t = useAccountTexts(), { kinds } = useTexts(), id = useId(), { busy, error, work } = useWork(), [saved, setSaved] = useState(false)
  const { settings } = account
  const [off, setOff] = useState(settings.off), [always, setAlways] = useState(settings.always.join('\n')), [never, setNever] = useState(settings.never.join('\n'))
  const now: Settings = { off: KINDS.filter((k) => off.includes(k)), always: toWords(always), never: toWords(never) }
  const changed = JSON.stringify(now) !== JSON.stringify(settings)
  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault(); setSaved(false)
    void work(async () => {
      try {
        onAccount(await save(account, now))
        setAlways(now.always.join('\n')); setNever(now.never.join('\n')); setSaved(true)
      } catch (problem) {
        if (problem instanceof ApiError && problem.code === 'changed_elsewhere') {
          const fresh = (await start()).account
          onAccount(fresh)
          if (fresh) { setOff(fresh.settings.off); setAlways(fresh.settings.always.join('\n')); setNever(fresh.settings.never.join('\n')) }
        }
        throw problem
      }
    })
  }
  return (
    <section className="white">
      <form onSubmit={submit} className="lists">
        <fieldset disabled={account.offline}>
          <legend>{t.kindsTitle}</legend>
          <p>{t.kindsText}</p>
          <div className="kinds">
            {KINDS.map((k) => <label key={k}><input type="checkbox" checked={!off.includes(k)} onChange={(e) => setOff(e.target.checked ? off.filter((o) => o !== k) : [...off, k])} />{kinds[k]}</label>)}
          </div>
        </fieldset>
        {([['always', always, setAlways], ['never', never, setNever]] as const).map(([name, value, set]) => (
          <div className="field" key={name}>
            <label htmlFor={id + name}>{t[name]}</label>
            <textarea id={id + name} rows={7} value={value} onChange={(e) => set(e.target.value)} spellCheck={false} autoComplete="off" disabled={account.offline} aria-describedby={`${id}${name}h`} />
            <p id={`${id}${name}h`} className="small">{t[`${name}Help`]}</p>
          </div>
        ))}
        <div className="saving">
          <button className="main" disabled={busy || !changed || account.offline}><Lock aria-hidden="true" />{busy ? t.waiting : t.save}</button>
          <p role="status">{account.offline ? t.offline : changed ? t.unsaved : saved ? t.saved : ''}</p>
        </div>
        <Wrong error={error} />
      </form>
    </section>
  )
}

function Security({ account, onAccount, onDeleted }: { account: Data; onAccount: (a: Data) => void; onDeleted: () => void }) {
  const t = useAccountTexts(), first = useWork(), second = useWork(), [done, setDone] = useState(false)
  const change = (e: SubmitEvent<HTMLFormElement>) => {
    const get = values(e), form = e.currentTarget
    setDone(false)
    if (get('new') !== get('repeat')) return first.setError('different')
    void first.work(async () => { onAccount(await changePassword(account, get('old'), get('new'))); form.reset(); setDone(true) })
  }
  const remove = (e: SubmitEvent<HTMLFormElement>) => { const get = values(e); void second.work(async () => { await deleteAccount(account, get('password')); onDeleted() }) }
  return (
    <section className="security">
      <form onSubmit={change}>
        <h2>{t.passwordTitle}</h2>
        <input type="text" name="username" autoComplete="username" value={account.username} readOnly hidden />
        <Field label={t.oldPassword} name="old" type="password" autoComplete="current-password" />
        <Field label={t.newPassword} name="new" type="password" autoComplete="new-password" minLength={10} help={t.passwordHelp} />
        <Field label={t.repeat} name="repeat" type="password" autoComplete="new-password" />
        <Wrong error={first.error} />
        <button className="plain" disabled={first.busy}>{first.busy ? t.waiting : t.change}</button>
        <p role="status">{done && t.changed}</p>
      </form>
      {account.role !== 'admin' && (
        <form onSubmit={remove}>
          <h2>{t.deleteTitle}</h2>
          <p>{t.deleteText}</p>
          <Field label={t.password} name="password" type="password" autoComplete="current-password" />
          <Wrong error={second.error} />
          <button className="plain" disabled={second.busy}>{second.busy ? t.waiting : t.deleteButton}</button>
        </form>
      )}
    </section>
  )
}

/** `account` is undefined as long as nobody knows whether someone is signed in. */
export function Account({ account, registration, onAccount }: { account: Data | null | undefined; registration: boolean; onAccount: (a: Data | null) => void }) {
  const t = useAccountTexts(), [deleted, setDeleted] = useState(false)
  if (account === undefined) return <Page title={t.link}><section role="status">{t.loading}</section></Page>
  if (!account) return <Page title={t.title} intro={deleted ? t.deleted : t.intro}><Enter registration={registration} onAccount={(a) => { setDeleted(false); onAccount(a) }} /></Page>
  return (
    <Page title={t.hello(account.username)}>
      <section className="row actions">
        {account.role === 'admin' && <a className="plain" href="#admin">{t.admin}</a>}
        <button className="plain" onClick={() => { onAccount(null); void signOut().catch(() => {}) }}>{t.logout}</button>
      </section>
      <Lists key={account.username} account={account} onAccount={onAccount} />
      {!account.offline && <Security account={account} onAccount={onAccount} onDeleted={() => { setDeleted(true); onAccount(null) }} />}
    </Page>
  )
}
