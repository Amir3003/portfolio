/**
 * Shared scroll timeline for the laptop story (progress 0 to 1 over the pinned section).
 * The WebGL scene and the DOM overlays both read these windows so they stay in sync.
 *
 *  0.000 - 0.046  intro, laptop slightly ajar
 *  0.046 - 0.215  outer lid and profile
 *  0.215 - 0.385  bottom chassis and architecture
 *  0.385 - 0.550  flips upright, lid opens on Lanvek AI
 *  0.565 - 0.720  Lanvek AI panel expands, holds, returns to the display
 *  0.725 - 0.745  display switches to QADAM
 *  0.750 - 0.900  QADAM panel expands, holds, returns to the display
 *  0.910 - 0.970  lid closes, hand-off to Contact
 *
 * The progress is not linear in scroll: each panel's hold is stretched into a parking zone (DWELLS).
 */

export interface PanelWindow {
  /** Panel fades in on the display. */
  fadeIn: readonly [number, number]
  /** Panel grows from the display to the full panel. */
  expand: readonly [number, number]
  /** Panel shrinks back onto the display. */
  collapse: readonly [number, number]
  /** Panel fades out on the display. */
  fadeOut: readonly [number, number]
}

export const VOYAGE_WINDOW: PanelWindow = {
  fadeIn: [0.56, 0.575],
  expand: [0.58, 0.62],
  collapse: [0.68, 0.71],
  fadeOut: [0.712, 0.722],
}

export const QADAM_WINDOW: PanelWindow = {
  fadeIn: [0.748, 0.76],
  expand: [0.765, 0.805],
  collapse: [0.865, 0.895],
  fadeOut: [0.897, 0.907],
}

/** Pinned scroll, in vh, that the progress timeline above was authored for. */
const TIMELINE_VH = 700
const TIMELINE_RANGE_VH = TIMELINE_VH - 100

/**
 * Parking zones. Each project panel gets a plateau in which the panel is fully open: the timeline
 * progress is held still for `extraVh` of extra scroll at the middle of the panel's hold, so the
 * plain hold (a third of a screen) becomes about 46vh, roughly 400px on a laptop or phone, about
 * 200px either side of its middle. That is enough that a wheel on inertia does not carry the reader
 * out of the open panel, and short enough that the first deliberate scroll from the margin shows
 * a response. Everything else on the timeline is unchanged; only the scroll-to-progress map
 * (`progressAtOffset`) knows about the extra distance.
 */
const DWELL_EXTRA_VH = 10
export const DWELLS = [VOYAGE_WINDOW, QADAM_WINDOW].map((w) => ({
  /** Progress at which the plateau sits (the middle of the panel's hold). */
  at: (w.expand[1] + w.collapse[0]) / 2,
  extraVh: DWELL_EXTRA_VH,
}))

/** Height of the pinned section in vh. The scroll range is this minus one viewport. */
export const STORY_HEIGHT_VH = TIMELINE_VH + DWELLS.reduce((sum, d) => sum + d.extraVh, 0)
/** Pinned scroll range in vh. */
export const STORY_RANGE_VH = STORY_HEIGHT_VH - 100

/** Scroll offset into the pinned section (vh, 0 to STORY_RANGE_VH) to timeline progress (0 to 1). */
export function progressAtOffset(offsetVh: number): number {
  let consumed = 0
  for (const d of DWELLS) {
    const start = d.at * TIMELINE_RANGE_VH + consumed
    if (offsetVh < start) break
    if (offsetVh < start + d.extraVh) return d.at
    consumed += d.extraVh
  }
  return clamp01((offsetVh - consumed) / TIMELINE_RANGE_VH)
}

/**
 * The scroll offset (vh) at which a progress is reached. For a plateau's own progress it is the
 * middle of the plateau, which is where the navigation links land.
 */
export function offsetOfProgress(p: number): number {
  let extra = 0
  for (const d of DWELLS) {
    if (p > d.at) extra += d.extraVh
    else if (p === d.at) extra += d.extraVh / 2
  }
  return p * TIMELINE_RANGE_VH + extra
}

/** The laptop display crossfades from the Lanvek AI artwork to QADAM. */
export const SCREEN_SWITCH: readonly [number, number] = [0.722, 0.745]

/** Pose keyframes of the laptop (see laptop-scene.tsx). */
export const POSE_KEYS = {
  introEnd: 0.046,
  lid: 0.138,
  lidHold: 0.215,
  bottom: 0.29,
  bottomHold: 0.385,
  upright: 0.445,
  open: 0.55,
  openHold: 0.91,
  closed: 0.97,
} as const

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x))

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** 0 = panel sits on the laptop display, 1 = fully expanded. */
export const expandAmount = (w: PanelWindow, p: number): number =>
  smoothstep(w.expand[0], w.expand[1], p) * (1 - smoothstep(w.collapse[0], w.collapse[1], p))

/** Panel layer opacity: on while the panel is anywhere between the display and full size. */
export const panelOpacity = (w: PanelWindow, p: number): number =>
  smoothstep(w.fadeIn[0], w.fadeIn[1], p) * (1 - smoothstep(w.fadeOut[0], w.fadeOut[1], p))

/** How far the page can be scrolled back up, in progress units, before a full-size panel starts to shrink. */
export const HOLD_BUFFER = 0.04

/**
 * Hysteresis on the way out. Once a panel has reached full size (`locked`), scrolling back up keeps it
 * fully open for `HOLD_BUFFER` of progress (about two or three wheel notches) and only then shrinks it,
 * over the range between that point and where its fade-in begins. A stray tick of the wheel, or a swipe
 * inside the embedded page that chains out to the page, no longer drops the live page back onto the 3D
 * display. Above the full-size point and below the start of the fade-in the progress passes through
 * unchanged, so the panel and the 3D scene never drift apart.
 */
export const stickyProgress = (w: PanelWindow, p: number, locked: boolean): number => {
  const start = w.fadeIn[0]
  const full = w.expand[1]
  const release = full - HOLD_BUFFER
  if (!locked || p < start || p >= full) return p
  if (p >= release) return full
  return start + ((p - start) * (full - start)) / (release - start)
}
