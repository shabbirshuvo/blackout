import { ArrowLeft } from 'lucide-react'
import { useContext } from 'react'
import { ROWS, results } from './results.ts'
import { LanguageContext } from './texts.ts'

export function Results() {
  const { lang } = useContext(LanguageContext), t = results[lang]
  const number = new Intl.NumberFormat(lang, { minimumFractionDigits: 1 }), most = Math.max(...ROWS.flatMap((r) => r.slice(2) as number[]))
  return (
    <main className="results">
      <section>
        <a className="link back" href="#"><ArrowLeft aria-hidden="true" />{t.back}</a>
        <h1>{t.title}</h1>
        <p className="intro">{t.intro}</p>
        <table>
          <thead><tr>{t.columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>{ROWS.map(([name, size, ...values], i) => (
            <tr key={name} className={i ? '' : 'ours'}>
              <th scope="row">{name}{!i && <small>{t.ours}</small>}</th>
              <td data-label={t.columns[1]}>{size} MB</td>
              {values.map((v, n) => <td key={n} data-label={t.columns[n + 2]}>{number.format(v)}<i aria-hidden="true" style={{ width: `${(v / most) * 100}%` }} /></td>)}
            </tr>
          ))}</tbody>
        </table>
        <p className="small">{t.tableNote}</p>
      </section>
      <section className="white">
        <h2>{t.weakTitle}</h2>
        <ul className="points">{t.weak.map(([name, text]) => <li key={name}><h3>{name}</h3><p>{text}</p></li>)}</ul>
      </section>
      <section>
        <h2>{t.fairTitle}</h2>
        <ul className="lines">{t.fair.map((f) => <li key={f}>{f}</li>)}</ul>
        <h2>{t.madeTitle}</h2>
        <p className="intro">{t.made}</p>
      </section>
    </main>
  )
}
