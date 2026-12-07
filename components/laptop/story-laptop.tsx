'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useRef, useState } from 'react'
import { motion, useMotionValueEvent, useTransform } from 'framer-motion'
import type { ScreenRect } from '@/components/laptop/laptop-scene'
import { QadamShowcase } from '@/components/laptop/qadam-showcase'
import {
  POSE_KEYS,
  QADAM_WINDOW,
  STORY_HEIGHT_VH,
  STORY_RANGE_VH,
  VOYAGE_WINDOW,
  expandAmount,
  offsetOfProgress,
  panelOpacity,
  stickyProgress,
  type PanelWindow,
} from '@/components/laptop/story-timeline'
import { useLaptopProgress } from '@/components/laptop/use-laptop-progress'
import { LanvekPanel } from '@/components/laptop/lanvek-panel'
import { getLenis } from '@/lib/lenis'

// WebGL scene, client only.
function SceneSkeleton() {
  return (
    <div aria-hidden="true" className="absolute inset-0 flex items-end justify-center pb-40">
      <div className="h-56 w-[min(70vw,34rem)] animate-pulse border border-neutral-800 bg-neutral-900/60" />
    </div>
  )
}

const LaptopScene = dynamic(() => import('@/components/laptop/laptop-scene'), {
  ssr: false,
  loading: () => <SceneSkeleton />,
})

/* -------------------------------------------------------------------------- */
/*  Layout constants                                                          */
/* -------------------------------------------------------------------------- */

/** Cell size of the `bg-grid` utility in globals.css. */
const GRID_PX = 48
/** Gap between the chassis bottom and the scroll cue at 0% scroll, in grid cells. */
const GAP_CELLS = 1.5

/** Expanded dashboard geometry (CSS px). Leaves the header and a scroll band clear. */
const PANEL_MAX_WIDTH = 1440
/** Narrower windows keep this layout width and scale the panel down, so the page inside never reflows. */
const PANEL_LAYOUT_MIN = 1280
const PANEL_MIN_HEIGHT = 360
/** Below this viewport width the panel uses the tighter phone geometry. */
const PANEL_NARROW = 640

function panelGeometry(vw: number) {
  return vw < PANEL_NARROW
    ? { gutter: 8, topClear: 60, bottomBand: 48 }
    : { gutter: 24, topClear: 84, bottomBand: 72 }
}

/**
 * Phones: in the story the panel is a landscape screen, a little wider than the laptop, instead of
 * a tall card that fills the viewport. It is laid out at a virtual width and scaled down to fit,
 * so the whole top of the page reads at a glance; "Open full screen" gives the real, readable page.
 */
const PHONE_PREVIEW_WIDTH = 560
/** Height of the phone preview as a share of its width. */
const PHONE_PREVIEW_RATIO = 0.74
/** Side margin of the phone preview, in CSS px. */
const PHONE_PREVIEW_GUTTER = 6

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

/** Scroll progress at which an anchor sits, as a share of the section height. */
const anchorTop = (p: number): string => `${(offsetOfProgress(p) / STORY_HEIGHT_VH) * 100}%`

const eventsFor = (v: number): 'auto' | 'none' => (v > 0.05 ? 'auto' : 'none')

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                 */
/* -------------------------------------------------------------------------- */

interface Column {
  label: string
  title: string
  body: string
  tags: string
}

/** Content for the architecture stage, shared by the 3D story and the static fallback. */
const COLUMNS: readonly Column[] = [
  {
    label: 'AI & Machine Learning',
    title: 'Neural modeling and ranking',
    body: 'PyTorch tensor pipelines, loss convergence optimization, deep representations, embeddings and destination ranking.',
    tags: 'PyTorch, vector math, rank loss',
  },
  {
    label: 'Systems Engineering & Stack',
    title: 'Low-level stack and runtime',
    body: 'Go pointer mechanics, struct field padding, zero-alloc hot paths, escape analysis and SQLite WAL concurrent transactions.',
    tags: 'Go runtime, SQLite WAL, zero-alloc',
  },
  {
    label: 'Academic & Languages',
    title: 'Astana node and linguistics',
    body: 'Undergraduate in AI & Machine Learning based in Astana. Fluent in Russian and English. Targeting Japanese JLPT N2 (currently studying via Genki and Renshuu).',
    tags: 'RU native, EN fluent, Targeting JA JLPT N2',
  },
]

/** Profile copy, shared by the 3D story and the static fallback. */
const PROFILE = {
  school: 'Qazaq AI Research University (QAIRU), AI & ML',
  focus:
    'Interested in systems engineering, software development and the design of autonomous AI systems.',
  reading: 'Haruki Murakami, Stephen Hawking, Michio Kaku, basketball and Japanese.',
} as const

/**
 * Story overlays sit on the sky (day turning to dusk), so they are printed like the boarding
 * pass: ink on paper, with the ticket's drop shadow.
 */
const PAPER_CARD =
  'overflow-hidden rounded-[18px] bg-[#F6F4EE] text-[#0C2633] shadow-[0_26px_44px_-12px_rgba(6,30,42,0.42),0_2px_4px_rgba(6,30,42,0.18)]'
/** Field label of the ticket: spaced capitals in the darkened sky blue (4.5:1 on paper). */
const PAPER_LABEL = 'font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-[#006A7A] sm:text-xs'

/**
 * Three columns, one ruled sheet: hairline dividers instead of three floating cards, no icons,
 * no blur. The columns still read left to right as AI, systems, academic.
 */
function SpecSheet({ id }: { id?: string }) {
  return (
    <div
      id={id}
      className={`${PAPER_CARD} grid w-full grid-cols-1 divide-y divide-[#0C2633]/12 text-left md:grid-cols-3 md:divide-x md:divide-y-0`}
    >
      {COLUMNS.map((c) => (
        <section key={c.label} className="flex flex-col gap-1 px-4 py-3 sm:gap-2 sm:p-6">
          <p className={PAPER_LABEL}>{c.label}</p>
          <h3 className="font-display text-[15px] font-bold text-[#0C2633] sm:text-lg">{c.title}</h3>
          <p className="text-[13px] leading-snug text-[#0C2633]/80 sm:text-[15px] sm:leading-relaxed">{c.body}</p>
          <p className="mt-auto pt-1 font-mono text-[11px] text-[#0C2633]/60 sm:pt-2 sm:text-xs">{c.tags}</p>
        </section>
      ))}
    </div>
  )
}

/**
 * Touch screens only. While the panel sits in the story it is a preview; this opens it as a
 * full screen overlay with its own scroll, and the same control closes it again.
 */
function FullscreenToggle({
  open,
  label,
  onOpen,
  onClose,
}: {
  open: boolean
  label: string
  onOpen: () => void
  onClose: () => void
}) {
  if (open) {
    return (
      <button
        type="button"
        onClick={onClose}
        aria-label={`Close ${label}`}
        className="fixed left-1/2 z-50 flex md:min-h-11 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-neutral-950/90 px-5 py-2.5 font-mono text-xs font-medium text-white shadow-lg transition-transform duration-150 ease-out active:scale-[0.97]"
        style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      >
        <span aria-hidden="true">✕</span> Close
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="absolute bottom-4 left-1/2 z-50 hidden md:min-h-11 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-neutral-950/85 px-5 py-2.5 font-mono text-xs font-medium text-white shadow-lg transition-transform duration-150 ease-out active:scale-[0.97] pointer-coarse:flex max-sm:bottom-auto max-sm:top-[calc(100%+14px/var(--ps,1))] max-sm:origin-top max-sm:scale-[calc(1/var(--ps,1))] max-sm:active:scale-[calc(0.97/var(--ps,1))]"
    >
      Open {label} full screen
      <span aria-hidden="true">↗</span>
    </button>
  )
}

export function StoryLaptop() {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const cueRef = useRef<HTMLDivElement>(null)
  const voyageRef = useRef<HTMLDivElement>(null)
  const qadamRef = useRef<HTMLDivElement>(null)
  const hintRef = useRef<HTMLDivElement>(null)

  /** Distance from the viewport bottom to the chassis bottom edge at 0% scroll. */
  const bottomInsetRef = useRef<number>(140)
  /** Written by the WebGL scene every frame: where the laptop display is on screen. */
  const screenRectRef = useRef<ScreenRect>({ x: 0, y: 0, w: 0, h: 0, valid: false })

  const [hasWebGL, setHasWebGL] = useState(true)
  /** True while the pinned section is on screen; the WebGL and DOM loops idle otherwise. */
  const [inView, setInView] = useState(true)
  /**
   * Phones: the panels do not scroll inside the story (a swipe always moves the page), and
   * "Open full screen" shows the same panel as a fixed overlay with its own scroll instead.
   */
  const [fullscreen, setFullscreen] = useState<'voyage' | 'qadam' | null>(null)
  const fullscreenRef = useRef<'voyage' | 'qadam' | null>(null)
  fullscreenRef.current = fullscreen

  useEffect(() => {
    if (!fullscreen) return
    const root = document.documentElement
    const previous = root.style.overflow
    root.style.overflow = 'hidden'
    // The panel owns the whole screen: the site header pills would sit on top of its own header.
    root.dataset.panelOpen = ''
    getLenis()?.stop()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      root.style.overflow = previous
      delete root.dataset.panelOpen
      getLenis()?.start()
      window.removeEventListener('keydown', onKey)
    }
  }, [fullscreen])
  const [reducedMotion, setReducedMotion] = useState(false)
  const [mounted, setMounted] = useState(false)

  /** Scrolls the page back to the open laptop, just before the panel grows out of its display. */
  const backToLaptop = useCallback(() => {
    const container = containerRef.current
    if (!container) return
    const rect = container.getBoundingClientRect()
    const range = rect.height - window.innerHeight
    const y = Math.round(window.scrollY + rect.top + (offsetOfProgress(POSE_KEYS.open - 0.005) / STORY_RANGE_VH) * range)
    // The pointer is on the panel when this is pressed: let the page move.
    window.dispatchEvent(new Event('story-panel-release'))
    const lenis = getLenis()
    if (lenis) lenis.scrollTo(y, { duration: 1 })
    else window.scrollTo({ top: y, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    setMounted(true)
    setHasWebGL(detectWebGL())
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(mql.matches)
    const handleChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    mql.addEventListener('change', handleChange)
    return () => mql.removeEventListener('change', handleChange)
  }, [])

  const handleContextLost = useCallback(() => setHasWebGL(false), [])

  const useFallback = reducedMotion || !hasWebGL

  useEffect(() => {
    const el = containerRef.current
    if (useFallback || !el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      rootMargin: '200px 0px',
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [useFallback])

  // Keep the chassis exactly 1.5 grid cells above the top edge of the scroll cue.
  useEffect(() => {
    if (useFallback) return
    const measure = () => {
      const viewport = viewportRef.current
      const cue = cueRef.current
      if (!viewport || !cue) return
      const v = viewport.getBoundingClientRect()
      const c = cue.getBoundingClientRect()
      bottomInsetRef.current = v.bottom - c.top + GAP_CELLS * GRID_PX
    }
    measure()
    window.addEventListener('resize', measure)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    if (observer && viewportRef.current) observer.observe(viewportRef.current)
    return () => {
      window.removeEventListener('resize', measure)
      observer?.disconnect()
    }
  }, [useFallback])

  // Section scroll progress, 0 to 1.
  const progress = useLaptopProgress(containerRef, !reducedMotion, viewportRef)

  // Hybrid transition: a native DOM dashboard starts exactly on the projected laptop display
  // and expands to a full-width, fully interactive panel. Everything is written straight to
  // the element style from one rAF loop, so React never re-renders while scrolling.
  useEffect(() => {
    if (useFallback || !inView) return
    const hint = hintRef.current
    const panels: Array<{ id: 'voyage' | 'qadam'; el: HTMLDivElement; window: PanelWindow; visible: boolean; locked: boolean; interactive: boolean; hovered: boolean }> = []
    if (voyageRef.current) panels.push({ id: 'voyage', el: voyageRef.current, window: VOYAGE_WINDOW, visible: false, locked: false, interactive: false, hovered: false })
    if (qadamRef.current) panels.push({ id: 'qadam', el: qadamRef.current, window: QADAM_WINDOW, visible: false, locked: false, interactive: false, hovered: false })
    if (panels.length === 0) return

    let raf = 0
    // Inputs of the last written frame: style writes are skipped while nothing moved, so an
    // idle pinned stage costs one comparison per frame (matters on iPad GPUs and batteries).
    let lastKey = ''

    // While the pointer is over an open panel the page behind it must not scroll: wheel ticks that
    // the embedded page cannot use (it sits at its top or bottom) would otherwise chain out to the
    // page and move the 3D scene. `overscroll-behavior` on our side cannot stop that for a framed
    // page, so the scroll position is held: any scroll while the pointer is over the panel is put
    // back. No CSS is touched (a changing `overflow` would also hide the scrollbar on hover), and
    // inside a parking zone the story is standing still, so the put-back is not visible.
    let holdY: number | null = null
    let suspendHold = false
    const onPageScroll = () => {
      if (holdY !== null && !suspendHold && window.scrollY !== holdY) window.scrollTo({ top: holdY, behavior: 'instant' })
    }
    const onRelease = () => {
      suspendHold = true
    }
    // Wheel timing, so keyboard focus is never moved while the wheel is in use.
    let lastWheel = -1e9
    const onWheelSeen = () => {
      lastWheel = performance.now()
    }
    const syncGuard = () => {
      const held = panels.some((p) => p.hovered)
      document.documentElement.toggleAttribute('data-panel-hover', held)
      if (held && holdY === null) {
        // Stop any glide the smooth scroll still has left, then hold where the page came to rest.
        getLenis()?.scrollTo(window.scrollY, { immediate: true, force: true })
        holdY = window.scrollY
      } else if (!held) {
        holdY = null
        suspendHold = false
      }
    }
    window.addEventListener('scroll', onPageScroll, { passive: true })
    window.addEventListener('story-panel-release', onRelease)
    window.addEventListener('wheel', onWheelSeen, { capture: true, passive: true })
    const release = (panel: (typeof panels)[number]) => {
      panel.interactive = false
      if (panel.hovered) {
        panel.hovered = false
        syncGuard()
      }
    }
    // Keyboard scrolling inside the embedded page works at once, with no click to find a spot.
    const focusPanel = (panel: (typeof panels)[number]) => {
      const el = panel.el
      const active = document.activeElement as HTMLElement | null
      const typing = !!active && (/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) || active.isContentEditable)
      // Never while the pointer is on the panel or the wheel is turning: the wheel needs no focus.
      if (!document.hasFocus() || typing || panel.hovered || performance.now() - lastWheel < 600) return
      // The embedded page, or for a native panel its scroll pane.
      const target = el.querySelector<HTMLElement>('iframe') ?? el.querySelector<HTMLElement>('[data-lenis-prevent]')
      if (!target || target === active) return
      if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) {
        target.tabIndex = -1
        target.style.outline = 'none'
      }
      target.focus({ preventScroll: true })
    }
    // When the page stops scrolling on an open panel (a nav link lands there, or a wheel settles),
    // keyboard focus goes into it as well.
    let focusTimer = 0
    const focusSettled = () => {
      const open = panels.find((p) => p.interactive && p.visible && fullscreenRef.current !== p.id)
      if (open) focusPanel(open)
    }
    const listeners: Array<() => void> = []
    for (const panel of panels) {
      const enter = (e: PointerEvent) => {
        if (e.pointerType === 'touch' || !panel.interactive) return
        panel.hovered = true
        syncGuard()
      }
      const leave = () => {
        if (!panel.hovered) return
        panel.hovered = false
        syncGuard()
      }
      // Lenis listens on the window: a wheel over an open panel is not the page's to smooth-scroll.
      const wheel = (e: WheelEvent) => {
        if (panel.interactive) e.stopPropagation()
      }
      panel.el.addEventListener('pointerenter', enter)
      panel.el.addEventListener('pointerleave', leave)
      panel.el.addEventListener('wheel', wheel, { passive: true })
      listeners.push(() => {
        panel.el.removeEventListener('pointerenter', enter)
        panel.el.removeEventListener('pointerleave', leave)
        panel.el.removeEventListener('wheel', wheel)
      })
    }

    const hide = (panel: (typeof panels)[number]) => {
      if (!panel.visible) return
      release(panel)
      panel.visible = false
      panel.el.style.visibility = 'hidden'
      panel.el.style.pointerEvents = 'none'
      panel.el.dataset.open = 'false'
      panel.el.style.opacity = '0'
    }

    const tick = () => {
      raf = requestAnimationFrame(tick)
      const viewport = viewportRef.current
      const rect = screenRectRef.current
      if (!viewport || !rect.valid) return

      const p = progress.get()
      const vw = viewport.clientWidth
      const vh = viewport.clientHeight
      const key = `${p}|${vw}|${vh}|${rect.x}|${rect.y}|${rect.w}|${rect.h}|${fullscreenRef.current}`
      if (key === lastKey) return
      lastKey = key

      // Final (expanded) box, shared by both panels.
      const { gutter, topClear, bottomBand } = panelGeometry(vw)
      const phone = vw < PANEL_NARROW
      // `fw` x `fh` is the layout size of the panel; `sF` scales it to the size it ends up on screen.
      const room = vw - gutter * 2
      const roomH = Math.max(PANEL_MIN_HEIGHT, vh - topClear - bottomBand)
      const scaled = !phone && room < PANEL_LAYOUT_MIN
      const fw = phone ? PHONE_PREVIEW_WIDTH : scaled ? PANEL_LAYOUT_MIN : Math.min(room, PANEL_MAX_WIDTH)
      const sF = phone ? (vw - PHONE_PREVIEW_GUTTER * 2) / fw : scaled ? room / PANEL_LAYOUT_MIN : 1
      const fh = phone ? Math.round(PHONE_PREVIEW_WIDTH * PHONE_PREVIEW_RATIO) : Math.round(roomH / sF)
      const endW = fw * sF
      const endH = fh * sF
      const fx = (vw - endW) / 2
      // On phones the screen grows around the middle of the laptop display.
      const fy = phone ? Math.max(topClear, Math.min(vh - bottomBand - endH, rect.y + rect.h / 2 - endH / 2)) : topClear
      // Uniform scale that covers the laptop display, cropped to the display rectangle.
      const s0 = Math.max(rect.w / fw, rect.h / fh)

      let hintOpacity = 0
      for (const panel of panels) {
        const el = panel.el
        if (fullscreenRef.current === panel.id) {
          // Full screen overlay: fixed to the viewport, ignores the scroll story.
          panel.visible = true
          el.style.position = 'fixed'
          el.style.zIndex = '80'
          el.style.width = '100%'
          el.style.height = '100dvh'
          el.style.setProperty('--ps', '1')
          el.style.transform = 'none'
          el.style.clipPath = 'none'
          el.style.visibility = 'visible'
          el.style.opacity = '1'
          el.style.pointerEvents = 'auto'
          release(panel)
          continue
        }
        el.style.position = ''
        el.style.zIndex = ''
        // Size it before it is ever shown: the embedded page loads at its final layout width and
        // is only scaled afterwards, never reflowed while the panel grows.
        el.style.width = `${fw}px`
        el.style.height = `${fh}px`
        el.style.setProperty('--ps', String(sF))

        // Once fully open the panel stays open until the page is scrolled back deliberately.
        if (p >= panel.window.expand[1]) panel.locked = true
        else if (p < panel.window.fadeIn[0]) panel.locked = false
        const pe = stickyProgress(panel.window, p, panel.locked)

        const opacity = panelOpacity(panel.window, pe)
        if (opacity < 0.001) {
          hide(panel)
          continue
        }
        panel.visible = true
        const e = expandAmount(panel.window, pe)
        const s = lerp(s0, sF, e)
        const x = lerp(rect.x, fx, e)
        const y = lerp(rect.y, fy, e)
        const visW = lerp(rect.w, endW, e)
        const visH = lerp(rect.h, endH, e)

        el.style.width = `${fw}px`
        el.style.height = `${fh}px`
        el.style.setProperty('--ps', String(sF))
        el.style.visibility = 'visible'
        el.style.opacity = String(opacity)

        if (e >= 0.999) {
          el.style.transform =
            sF === 1
              ? `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`
              : `translate3d(${x}px, ${y}px, 0) scale(${sF})`
          el.style.clipPath = 'none'
        } else {
          const clipRight = Math.max(0, fw - visW / s)
          const clipBottom = Math.max(0, fh - visH / s)
          el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s})`
          el.style.clipPath = `inset(0px ${clipRight}px ${clipBottom}px 0px round ${12 / s}px)`
        }

        // Interactive only when fully expanded: no pointer interception at any other time.
        const interactive = e > 0.98 && opacity > 0.98
        el.style.pointerEvents = interactive ? 'auto' : 'none'
        el.dataset.open = interactive ? 'true' : 'false'
        if (interactive) {
          window.clearTimeout(focusTimer)
          focusTimer = window.setTimeout(focusSettled, 220)
        }
        if (interactive !== panel.interactive) {
          if (interactive) {
            panel.interactive = true
            if (el.matches(':hover')) {
              panel.hovered = true
              syncGuard()
            }
            focusPanel(panel)
          } else release(panel)
        }
        hintOpacity = Math.max(hintOpacity, e * opacity)
      }
      if (hint) hint.style.opacity = String(hintOpacity)
    }

    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(focusTimer)
      window.removeEventListener('scroll', onPageScroll)
      window.removeEventListener('story-panel-release', onRelease)
      window.removeEventListener('wheel', onWheelSeen, { capture: true })
      holdY = null
      listeners.forEach((off) => off())
      panels.forEach((panel) => {
        release(panel)
        hide(panel)
      })
      if (hint) hint.style.opacity = '0'
    }
  }, [useFallback, inView, progress])

  // Initial scroll cue.
  const scrollCueOpacity = useTransform(progress, [0, 0.046, 0.077], [1, 0.6, 0])

  // Phones: the cards sit right over the laptop, so a half-faded card reads as a glitch when the
  // reader stops mid-fade. There each card is either fully shown or hidden, with a short CSS fade.
  const [snapCards, setSnapCards] = useState(false)
  const snapRef = useRef(false)
  useEffect(() => {
    const mql = window.matchMedia('(max-width: 767px)')
    const apply = () => {
      snapRef.current = mql.matches
      setSnapCards(mql.matches)
    }
    apply()
    mql.addEventListener('change', apply)
    return () => mql.removeEventListener('change', apply)
  }, [])
  const snap = (v: number) => (snapRef.current ? (v > 0.5 ? 1 : 0) : v)

  // Stage 1: outer lid and profile.
  const stage1Fade = useTransform(progress, [0.077, 0.123, 0.2, 0.23], [0, 1, 1, 0])
  const stage1Opacity = useTransform(stage1Fade, snap)
  const stage1Y = useTransform(progress, [0.077, 0.123, 0.2, 0.23], [20, 0, 0, -20])
  const stage1Events = useTransform(stage1Opacity, eventsFor)

  // Stage 2 and 3: bottom chassis and architecture.
  const stage2Fade = useTransform(progress, [0.245, 0.29, 0.368, 0.4], [0, 1, 1, 0])
  const stage2Opacity = useTransform(stage2Fade, snap)
  const stage2Y = useTransform(progress, [0.245, 0.29, 0.368, 0.4], [20, 0, 0, -20])
  const stage2Events = useTransform(stage2Opacity, eventsFor)

  // The 3D scene steps aside while a project panel is expanded, comes back between the two
  // projects and for the closing sequence, and fades out for the hand-off to Contact.
  const sceneOpacity = useTransform(
    progress,
    [
      0,
      VOYAGE_WINDOW.expand[0] + 0.01,
      VOYAGE_WINDOW.expand[1],
      VOYAGE_WINDOW.collapse[0],
      VOYAGE_WINDOW.collapse[1],
      QADAM_WINDOW.expand[0] + 0.01,
      QADAM_WINDOW.expand[1],
      QADAM_WINDOW.collapse[0],
      QADAM_WINDOW.collapse[1],
      0.985,
      1,
    ],
    [1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0],
  )
  // Stop rendering WebGL while the scene is fully faded out behind an expanded panel: the
  // reader may sit there for a while and a hidden 60 fps canvas drains tablets for nothing.
  // Only threshold crossings set state, so this is not a per-frame render.
  const [sceneVisible, setSceneVisible] = useState(true)
  useMotionValueEvent(sceneOpacity, 'change', (v) => setSceneVisible(v > 0.001))

  // Static fallback for reduced motion or missing WebGL.
  if (useFallback) {
    return (
      <div className="relative mx-auto flex max-w-6xl flex-col gap-16 px-4 py-24">
        <div id="about" className={`${PAPER_CARD} flex flex-col items-start gap-5 px-6 py-8 sm:px-10 sm:py-10`}>
          <p className={PAPER_LABEL}>Astana, Kazakhstan · Undergraduate student</p>
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#0C2633] sm:text-5xl">
            17-year-old AI & ML Engineer <span className="whitespace-nowrap">Amir Nagiyev</span>
          </h2>
          <p className="max-w-xl text-lg leading-relaxed text-[#0C2633]/80">
            Building neural networks on top of a low-level mindset: from tensor graphs in PyTorch to
            zero-allocation hot paths in Go.
          </p>
          <p className="max-w-2xl text-base leading-relaxed text-[#0C2633]/80">
            Studying at {PROFILE.school}. {PROFILE.focus}
          </p>
          <p className="max-w-2xl text-sm leading-relaxed text-[#0C2633]/70">
            <span className="font-mono text-[#0C2633]">Interests: </span>
            {PROFILE.reading}
          </p>
        </div>

        <SpecSheet id="architecture" />

        <div id="voyage" className="h-[720px] w-full lg:h-[640px]">
          <LanvekPanel />
        </div>

        <div id="qadam" className="h-[720px] w-full lg:h-[640px]">
          <QadamShowcase />
        </div>
      </div>
    )
  }

  return (
    <div ref={containerRef} className="relative" style={{ height: `${STORY_HEIGHT_VH}vh` }}>
      {/* Anchors, placed where each stage holds in the scroll range. */}
      <div id="about" className="absolute" style={{ top: anchorTop(0.17) }} />
      <div id="architecture" className="absolute" style={{ top: anchorTop(0.33) }} />
      <div id="voyage" className="absolute" style={{ top: anchorTop((VOYAGE_WINDOW.expand[1] + VOYAGE_WINDOW.collapse[0]) / 2) }} />
      <div id="qadam" className="absolute" style={{ top: anchorTop((QADAM_WINDOW.expand[1] + QADAM_WINDOW.collapse[0]) / 2) }} />

      {/* Sticky creates a stacking context: lift it above the site header while a panel is full screen. */}
      <div
        ref={viewportRef}
        className={`sticky top-0 h-screen w-full md:pointer-coarse:h-svh overflow-hidden ${fullscreen ? 'z-[70]' : ''}`}
      >
        {/* Layer 10: WebGL laptop. Never receives pointer events. */}
        {mounted && (
          <motion.div
            style={{ opacity: sceneOpacity }}
            className="pointer-events-none absolute inset-0 z-10"
          >
            <LaptopScene
              progress={progress}
              active={inView && sceneVisible}
              onContextLost={handleContextLost}
              bottomInsetRef={bottomInsetRef}
              screenRectRef={screenRectRef}
            />
          </motion.div>
        )}

        {/* Layer 20: story overlays. Each one is interactive only while it is visible. */}
        <div className="pointer-events-none absolute inset-0 z-20 mx-auto flex w-full max-w-6xl flex-col items-center justify-between px-4 py-8 sm:px-6 sm:py-10">
          {/* Initial state: only the scroll cue */}
          <motion.div
            ref={cueRef}
            style={{ opacity: scrollCueOpacity }}
            aria-hidden="true"
            className="pointer-events-none absolute bottom-8 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2"
          >
            {/* Luggage tag under the laptop: the carry-on of the same trip as the ticket above. */}
            <span className="flex items-center gap-2 rounded-full bg-[#F6F4EE] px-3.5 py-1.5 font-display text-[11px] font-bold uppercase tracking-[0.16em] text-[#0C2633] shadow-[0_8px_18px_-6px_rgba(6,30,42,0.4)]">
              <span className="size-1.5 rounded-full bg-[#FEC50C]" />
              Carry-on · AN 2029
            </span>
            <span className="h-5 w-px bg-[#0C2633]/40" />
          </motion.div>

          {/* Stage 1: outer lid and profile */}
          <motion.div
            style={{ opacity: stage1Opacity, y: stage1Y, pointerEvents: stage1Events }}
            className={`${PAPER_CARD} ${snapCards ? 'transition-opacity duration-300 motion-reduce:transition-none' : ''} absolute inset-x-4 top-[11vh] mx-auto flex max-w-2xl flex-col items-center gap-2.5 px-5 py-5 text-center sm:top-[15vh] sm:gap-3 sm:px-8 sm:py-7`}
          >
            <p className={PAPER_LABEL}>Profile</p>
            <h2 className="font-display text-xl font-extrabold leading-tight tracking-tight text-[#0C2633] sm:text-3xl">
              17-year-old AI &amp; ML Engineer <span className="whitespace-nowrap">Amir Nagiyev</span>
            </h2>
            <p className="max-w-xl text-pretty text-sm leading-relaxed text-[#0C2633]/80">
              Astana, Kazakhstan · Studying at {PROFILE.school}. {PROFILE.focus}
            </p>
            <p className="max-w-2xl text-pretty text-xs leading-relaxed text-[#0C2633]/70 sm:text-sm">
              <span className="font-mono text-[#0C2633]">Interests: </span>
              {PROFILE.reading}
            </p>
          </motion.div>

          {/* Stage 2 and 3: bottom chassis and architecture */}
          <motion.div
            style={{ opacity: stage2Opacity, y: stage2Y, pointerEvents: stage2Events }}
            className={`${snapCards ? 'transition-opacity duration-300 motion-reduce:transition-none' : ''} absolute inset-x-4 top-[11vh] mx-auto flex max-w-6xl flex-col items-center gap-3 sm:top-[19vh] sm:gap-4`}
          >
            <h2 className="text-balance rounded-full bg-[#0C2633] px-5 py-2 text-center font-display text-base font-extrabold tracking-tight text-[#F6F4EE] shadow-[0_10px_24px_-10px_rgba(6,30,42,0.5)] sm:text-2xl">
              Physical rigor, system architecture
            </h2>
            <SpecSheet />
          </motion.div>

        </div>

        {/* Layer 30: native project panels (Lanvek AI, then QADAM). Normal DOM subtrees (no portal, no CSS 3D),
            positioned and scaled from the rAF loop above. Hidden and non-interactive until
            the laptop is open and the panel has fully expanded. */}
        <div
          ref={voyageRef}
          id="voyage-panel"
          data-fullscreen={fullscreen === 'voyage'}
          className="story-panel absolute left-0 top-0 z-30 origin-top-left"
          style={{ visibility: 'hidden', opacity: 0, pointerEvents: 'none' }}
        >
          <LanvekPanel onBack={backToLaptop} />
          <FullscreenToggle
            open={fullscreen === 'voyage'}
            label="Lanvek AI"
            onOpen={() => setFullscreen('voyage')}
            onClose={() => setFullscreen(null)}
          />
        </div>
        <div
          ref={qadamRef}
          id="qadam-panel"
          data-fullscreen={fullscreen === 'qadam'}
          className="story-panel absolute left-0 top-0 z-30 origin-top-left"
          style={{ visibility: 'hidden', opacity: 0, pointerEvents: 'none' }}
        >
          <QadamShowcase />
          <FullscreenToggle
            open={fullscreen === 'qadam'}
            label="QADAM"
            onOpen={() => setFullscreen('qadam')}
            onClose={() => setFullscreen(null)}
          />
        </div>

        {/* Layer 30: scroll hint in the band below the dashboard. The page scrolls normally
            wherever the cursor is outside a dashboard scroll pane. */}
        <div
          ref={hintRef}
          className="pointer-events-none absolute inset-x-0 bottom-5 z-30 flex justify-center"
          style={{ opacity: 0 }}
        >
          <span className="rounded-full bg-[#0C2633]/85 px-3.5 py-1 font-mono text-[11px] text-[#F6F4EE]">
            <span className="pointer-coarse:hidden">Scroll here, outside the panel, to continue</span>
            <span className="hidden pointer-coarse:inline">Swipe to continue</span>
          </span>
        </div>
      </div>
    </div>
  )
}
