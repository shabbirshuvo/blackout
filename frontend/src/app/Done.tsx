import { ArrowLeft, Download } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import type { EngineClient } from '../engine/client.ts'
import type { Cleaned } from '../engine/engine.ts'
import type { DocumentInfo } from '../engine/types.ts'
import { PageView } from './PageView.tsx'
import { pageList } from './parts.tsx'
import { useTexts } from './texts.ts'

export function Done({ engine, info, cleaned, count, onBack, onClose }: { engine: EngineClient; info: DocumentInfo; cleaned: Cleaned; count: number; onBack: () => void; onClose: () => void }) {
  const t = useTexts(), { report, file } = cleaned
  const url = useMemo(() => (report.ok ? URL.createObjectURL(new Blob([file as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })) : ''), [file, report.ok])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  return (
    <main className="done">
      <div className="result" role="status">
        <h1>{report.ok ? t.doneTitle : t.leakTitle}</h1>
        {report.ok ? (
          <>
            <p>{t.doneText(count)}</p>
            <p className="self">{t.doneSelf}</p>
            {report.pictures.length > 0 && <p>{t.donePictures(pageList(report.pictures))}</p>}
            {report.lost > 0 && <p>{t.doneLost(report.lost)}</p>}
            <a className="main big" href={url} download={t.fileName}><Download aria-hidden="true" />{t.download}</a>
            <p className="small">{t.doneName}</p>
          </>
        ) : (
          <><p>{t.leakText}</p><ul className="leaks">{report.leaks.map((l) => <li key={l}>{l}</li>)}</ul></>
        )}
        <div className="row">
          <button className="plain" onClick={onBack}><ArrowLeft aria-hidden="true" />{t.back}</button>
          <button className="plain" onClick={onClose}>{t.another}</button>
        </div>
      </div>
      <section className="sheets" aria-label={t.pages}>
        {info.pages.map((p, i) => <PageView key={i} engine={engine} version="clean" page={i} ratio={p.width / p.height} label={t.page(i + 1)} />)}
      </section>
    </main>
  )
}
