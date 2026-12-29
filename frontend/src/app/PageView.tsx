import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { EngineClient } from '../engine/client.ts'
import type { Version } from '../engine/protocol.ts'

/** One page as a picture. It is only drawn while it is near the visible part, so long documents need little memory. */
export function PageView({ engine, version, page, ratio, label, onSeen, children }: {
  engine: EngineClient; version: Version; page: number; ratio: number; label: string; onSeen?: (page: number) => void; children?: ReactNode
}) {
  const frame = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), end = useRef<HTMLSpanElement>(null)
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined'), [width, setWidth] = useState(0)

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !frame.current) return
    const close = new IntersectionObserver(([e]) => { setNear(e.isIntersecting); if (e.isIntersecting) setWidth(e.boundingClientRect.width) }, { rootMargin: '800px' })
    const size = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    close.observe(frame.current); size.observe(frame.current)
    return () => { close.disconnect(); size.disconnect() }
  }, [])

  useEffect(() => {
    if (!onSeen || typeof IntersectionObserver === 'undefined' || !end.current) return
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) onSeen(page) })
    seen.observe(end.current)
    return () => seen.disconnect()
  }, [onSeen, page])

  // Steps of 200 points, so that dragging the window does not draw every single width.
  const points = Math.ceil((width * Math.min(devicePixelRatio || 1, 2)) / 200) * 200
  useEffect(() => {
    if (!near || !points) return
    let old = false
    const timer = setTimeout(() => engine.render(version, page, points).then((p) => {
      const c = canvas.current
      if (old || !c) return
      c.width = p.width; c.height = p.height
      c.getContext('2d')?.putImageData(new ImageData(p.pixels, p.width, p.height), 0, 0)
      c.dataset.drawn = 'true'
    }, () => {}), 60)
    return () => { old = true; clearTimeout(timer) }
  }, [engine, version, page, near, points])

  return (
    <div ref={frame} className="sheet" role="group" aria-label={label} data-page={page} style={{ aspectRatio: String(ratio) }}>
      {near && <canvas ref={canvas} aria-hidden="true" />}
      <span ref={end} className="end" />
      {children}
    </div>
  )
}
