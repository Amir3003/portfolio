'use client'

import { useEffect, useRef, useState } from 'react'
import { voyageLinks } from '@/lib/site'

const HOST = voyageLinks.site.replace(/^https?:\/\//, '')

/**
 * Lanvek AI in the laptop story: the live site in a browser window. The panel is the frame (address
 * bar, links to the site and the source); the product itself is the real page, embedded. The page is
 * requested only once the story reaches the panel, so visitors who never get there do not load it.
 */
export function LanvekPanel() {
  const rootRef = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)

  useEffect(() => {
    const el = rootRef.current
    if (!el || near) return
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true)
      return
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setNear(true)
        io.disconnect()
      }
    })
    io.observe(el)
    return () => io.disconnect()
  }, [near])

  return (
    <div
      ref={rootRef}
      className="relative isolate flex h-full w-full flex-col overflow-hidden rounded-2xl border border-slate-300/70 bg-white font-sans text-slate-900 antialiased shadow-[0_24px_80px_rgba(0,0,0,0.45)]"
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-slate-100 px-3 py-2 sm:gap-3 sm:px-4">
        <div className="hidden items-center gap-1.5 sm:flex" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-slate-300" />
          <span className="size-2.5 rounded-full bg-slate-300" />
          <span className="size-2.5 rounded-full bg-slate-300" />
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 font-mono text-[12px] text-slate-600">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-emerald-600">
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          <span className="truncate font-semibold text-slate-900">{HOST}</span>
        </div>
        <a
          href={voyageLinks.site}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3 font-mono text-[11px] font-semibold text-white transition-colors hover:bg-slate-700"
        >
          <span className="hidden sm:inline">Open site</span>
          <span className="sm:hidden">Open</span>
          <span aria-hidden="true">↗</span>
        </a>
        <a
          href={voyageLinks.repo}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 font-mono text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:inline-flex"
        >
          GitHub <span aria-hidden="true">↗</span>
        </a>
      </header>

      <div className="relative min-h-0 flex-1 bg-white">
        {/* Sits under the frame: what shows while the site loads, or if the frame stays empty. */}
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-6 text-center">
          <p className="font-mono text-[12px] uppercase tracking-[0.16em] text-slate-500">Lanvek AI</p>
          <p className="text-sm text-slate-600">{HOST}</p>
        </div>
        <iframe
          title="Lanvek AI, AI travel concierge for travel agencies"
          src={near ? voyageLinks.site : undefined}
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          className="absolute inset-0 block size-full border-0 bg-transparent"
        />
      </div>
    </div>
  )
}
