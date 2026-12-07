import { CanvasTexture, SRGBColorSpace } from 'three'

const LIME = '#a3e635'
const CYAN = '#2dd4bf'
const AMBER = '#fbbf24'
const MUTED = 'rgba(255, 255, 255, 0.45)'

/** Reads a font stack from a CSS custom property set by next/font, with a system fallback. */
function cssFont(variable: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback
  const family = getComputedStyle(document.documentElement).getPropertyValue(variable).trim()
  return family ? `${family}, ${fallback}` : fallback
}

/** Site fonts for canvas artwork, resolved when a texture is drawn (after fonts have loaded). */
export function textureFonts(): { sans: string; mono: string } {
  return {
    sans: cssFont('--font-ui', 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'),
    mono: cssFont('--font-code', 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'),
  }
}

let SANS = textureFonts().sans
let MONO = textureFonts().mono

/**
 * Supersampling factor for the procedural artwork. The drawing code works in logical units;
 * the backing canvas is this many times larger so text and fine lines stay crisp on high-DPI
 * displays. Lower on small screens to keep GPU memory in check.
 */
export function textureScale(): number {
  if (typeof window === 'undefined') return 1
  const shortSide = Math.min(window.screen.width, window.screen.height)
  return shortSide < 768 ? 1.25 : 1.75
}

/** Logical drawing size; the real canvas is `scale` times larger. */
interface Surface {
  width: number
  height: number
}

export function makeCanvas(
  width: number,
  height: number,
  scale: number,
): [Surface, CanvasRenderingContext2D, HTMLCanvasElement] {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas context unavailable')
  ctx.scale(canvas.width / width, canvas.height / height)
  ctx.imageSmoothingQuality = 'high'
  // Refresh the font stacks per texture so they pick up fonts that finished loading.
  const fonts = textureFonts()
  SANS = fonts.sans
  MONO = fonts.mono
  return [{ width, height }, ctx, canvas]
}

export function toTexture(canvas: HTMLCanvasElement, maxAnisotropy: number): CanvasTexture {
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  // Strong anisotropic filtering keeps the artwork sharp at the steep angles of the flips.
  texture.anisotropy = Math.min(16, maxAnisotropy)
  texture.needsUpdate = true
  return texture
}

/**
 * Procedural laptop lid texture: Sleek dark matte aluminum with minimalist AN laser engraving
 * and profile identification: "17-year-old AI & ML Engineer Amir Nagiyev".
 */
export function createLidTexture(maxAnisotropy: number, scale = textureScale()): CanvasTexture {
  const [c, ctx, canvas] = makeCanvas(1400, 920, scale)

  // Dark matte metallic finish
  ctx.fillStyle = '#0d0d10'
  ctx.fillRect(0, 0, c.width, c.height)

  // Perimeter guide line
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)'
  ctx.lineWidth = 2
  ctx.strokeRect(36, 36, c.width - 72, c.height - 72)

  // Minimalist center emblem
  const cx = c.width / 2
  const cy = c.height / 2 - 40

  ctx.fillStyle = '#f5f5f5'
  ctx.font = `700 120px ${SANS}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('AN', cx, cy)

  // Accent line under emblem
  ctx.fillStyle = LIME
  ctx.fillRect(cx - 32, cy + 68, 64, 4)

  // Clean Profile Headline on Outer Lid
  ctx.fillStyle = '#ffffff'
  ctx.font = `600 32px ${SANS}`
  ctx.fillText('17-year-old AI & ML Engineer Amir Nagiyev', cx, cy + 120)

  // Bottom engineering stamp
  ctx.fillStyle = MUTED
  ctx.font = `500 18px ${MONO}`
  ctx.fillText('ASTANA ARCHITECTURE NODE // NEURAL SYSTEMS RUNTIME', cx, c.height - 84)

  ctx.fillStyle = 'rgba(163, 230, 53, 0.7)'
  ctx.font = `600 15px ${MONO}`
  ctx.fillText('MODEL 01 · TENSOR CORES & ZERO-ALLOC PIPELINES', cx, c.height - 54)

  return toTexture(canvas, maxAnisotropy)
}

/**
 * Bottom chassis deck texture: Realistic ventilation grates, Torx screw markings,
 * rubber foot alignments, and laser-engraved regulatory hardware specifications.
 */
export function createBottomChassisTexture(maxAnisotropy: number, scale = textureScale()): CanvasTexture {
  const [c, ctx, canvas] = makeCanvas(1400, 920, scale)

  // Dark anodized bottom plate finish
  ctx.fillStyle = '#0b0b0e'
  ctx.fillRect(0, 0, c.width, c.height)

  // Outer bevel line
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)'
  ctx.lineWidth = 2
  ctx.strokeRect(30, 30, c.width - 60, c.height - 60)

  // Torx screws around perimeter (8 points)
  const screwCoords = [
    [50, 50],
    [c.width / 2, 45],
    [c.width - 50, 50],
    [50, c.height / 2],
    [c.width - 50, c.height / 2],
    [50, c.height - 50],
    [c.width / 2, c.height - 45],
    [c.width - 50, c.height - 50],
  ]

  ctx.fillStyle = '#1e1e24'
  ctx.strokeStyle = '#272730'
  ctx.lineWidth = 1.5
  screwCoords.forEach(([sx, sy]) => {
    ctx.beginPath()
    ctx.arc(sx, sy, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  })

  // Horizontal ventilation intake cooling grilles (dual-band array across upper chassis)
  const ventTop = 130
  const ventW = c.width - 240
  const ventStartX = 120
  const slotCount = 52
  const slotSpacing = ventW / slotCount
  const slotWidth = slotSpacing * 0.55

  // Band 1
  for (let i = 0; i < slotCount; i++) {
    const vx = ventStartX + i * slotSpacing
    ctx.fillStyle = '#040406'
    ctx.beginPath()
    ctx.roundRect(vx, ventTop, slotWidth, 34, 4)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'
    ctx.lineWidth = 1
    ctx.stroke()
  }

  // Band 2
  for (let i = 0; i < slotCount; i++) {
    const vx = ventStartX + i * slotSpacing
    ctx.fillStyle = '#040406'
    ctx.beginPath()
    ctx.roundRect(vx, ventTop + 44, slotWidth, 34, 4)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'
    ctx.lineWidth = 1
    ctx.stroke()
  }

  // Exhaust vent slits near rear hinge
  const exhaustTop = 70
  for (let i = 0; i < slotCount; i += 2) {
    const vx = ventStartX + i * slotSpacing
    ctx.fillStyle = '#060608'
    ctx.beginPath()
    ctx.roundRect(vx, exhaustTop, slotWidth * 1.5, 14, 2)
    ctx.fill()
  }

  // Center Laser-Engraved Engineering & Regulatory Block
  const blockX = c.width / 2
  const blockY = 360

  ctx.textAlign = 'center'
  ctx.fillStyle = '#e4e4e7'
  ctx.font = `600 24px ${MONO}`
  ctx.fillText('MODEL 01 · TENSOR CORE NODE · ASTANA', blockX, blockY)

  ctx.fillStyle = MUTED
  ctx.font = `500 15px ${MONO}`
  ctx.fillText('SYSTEM ARCHITECTURE: PYTORCH / GO RUNTIME / SQLITE WAL CONCURRENCY', blockX, blockY + 36)
  ctx.fillText('SERIAL NO: AN-2026-ASTANA-AI-NODE-01  |  RATED 20V === 6.5A 130W', blockX, blockY + 66)
  ctx.fillText('DESIGNED BY AMIR NAGIYEV IN ASTANA, KAZAKHSTAN', blockX, blockY + 96)

  // Technical glyphs & regulatory boxes
  const badges = ['CE', 'FCC', 'ROHS', 'AI/ML-99', 'ARM64']
  const totalBadgesWidth = badges.length * 90
  const badgeStartX = (c.width - totalBadgesWidth) / 2

  badges.forEach((b, idx) => {
    const bx = badgeStartX + idx * 90
    const by = blockY + 130
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)'
    ctx.strokeRect(bx, by, 76, 26)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)'
    ctx.font = `600 12px ${MONO}`
    ctx.fillText(b, bx + 38, by + 18)
  })

  // Lower chassis ventilation & rubber foot guidelines
  ctx.fillStyle = 'rgba(163, 230, 53, 0.5)'
  ctx.font = `500 14px ${MONO}`
  ctx.fillText('THERMAL REGIME: PASSIVE DUAL HEATPIPE + LOW-NOISE TURBINE', blockX, c.height - 110)

  return toTexture(canvas, maxAnisotropy)
}

/**
 * Keyboard deck texture: Precision dark chiclet keys, trackpad, and speaker grilles.
 */
export function createKeyboardDeckTexture(maxAnisotropy: number, scale = textureScale()): CanvasTexture {
  const [c, ctx, canvas] = makeCanvas(1400, 900, scale)

  // Deck surface
  ctx.fillStyle = '#111114'
  ctx.fillRect(0, 0, c.width, c.height)

  // Keyboard recess area
  const kbX = 140
  const kbY = 70
  const kbW = c.width - 280
  const kbH = 460

  ctx.fillStyle = '#09090b'
  ctx.beginPath()
  ctx.roundRect(kbX, kbY, kbW, kbH, 12)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)'
  ctx.lineWidth = 2
  ctx.stroke()

  // 5 rows of chiclet keys
  const rows = 5
  const keyGap = 8
  const rowHeight = (kbH - (rows + 1) * keyGap) / rows

  for (let r = 0; r < rows; r++) {
    const y = kbY + keyGap + r * (rowHeight + keyGap)
    const cols = r === 4 ? 8 : 14
    const keyWidth = (kbW - (cols + 1) * keyGap) / cols

    for (let col = 0; col < cols; col++) {
      let kw = keyWidth
      let kx = kbX + keyGap + col * (keyWidth + keyGap)

      // Spacebar on last row
      if (r === 4 && col === 3) {
        kw = keyWidth * 3.5 + keyGap * 2.5
      } else if (r === 4 && col > 3 && col < 6) {
        continue
      }

      ctx.fillStyle = '#18181b'
      ctx.beginPath()
      ctx.roundRect(kx, y, kw, rowHeight, 6)
      ctx.fill()

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'
      ctx.lineWidth = 1
      ctx.stroke()
    }
  }

  // Large precision glass trackpad
  const tpW = 340
  const tpH = 240
  const tpX = (c.width - tpW) / 2
  const tpY = kbY + kbH + 50

  ctx.fillStyle = '#0c0c0e'
  ctx.beginPath()
  ctx.roundRect(tpX, tpY, tpW, tpH, 14)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // Speaker grilles on left & right of keyboard
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)'
  for (let x = 60; x < kbX - 25; x += 10) {
    for (let y = kbY + 30; y < kbY + kbH - 30; y += 12) {
      ctx.fillRect(x, y, 3, 3)
      ctx.fillRect(c.width - x - 3, y, 3, 3)
    }
  }

  return toTexture(canvas, maxAnisotropy)
}

/**
 * Display texture: the Lanvek AI home page (lanvek-ai.com) as it looks today, drawn to match the
 * live site that the framed panel expands into: dusk-over-the-sea hero, the headline, the three
 * figures and the manager note. Only copy and figures taken from the site itself.
 */
export function createDefaultScreenTexture(maxAnisotropy: number, scale = textureScale()): CanvasTexture {
  const [c, ctx, canvas] = makeCanvas(1600, 1000, scale)
  const W = c.width
  const H = c.height

  const pill = (x: number, y: number, w: number, h: number, fill: string, stroke?: string) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, h / 2)
    ctx.fill()
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = 2
      ctx.stroke()
    }
  }
  const text = (
    s: string,
    x: number,
    y: number,
    font: string,
    color: string,
    align: CanvasTextAlign = 'left',
  ) => {
    ctx.font = font
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(s, x, y)
  }

  // Hero photo: dusk sky over the sea, sampled from the live page.
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#3c4c5a')
  sky.addColorStop(0.2, '#5a6570')
  sky.addColorStop(0.42, '#7d8288')
  sky.addColorStop(0.62, '#515a62')
  sky.addColorStop(0.82, '#5d6069')
  sky.addColorStop(1, '#9c9ca2')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)
  // Warm break in the clouds on the left, the lit water on the right.
  const glow = ctx.createRadialGradient(W * 0.18, H * 0.3, 0, W * 0.18, H * 0.3, W * 0.42)
  glow.addColorStop(0, 'rgba(226, 178, 132, 0.34)')
  glow.addColorStop(1, 'rgba(226, 178, 132, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  const sea = ctx.createRadialGradient(W * 0.86, H * 0.72, 0, W * 0.86, H * 0.72, W * 0.5)
  sea.addColorStop(0, 'rgba(56, 170, 174, 0.45)')
  sea.addColorStop(1, 'rgba(56, 170, 174, 0)')
  ctx.fillStyle = sea
  ctx.fillRect(0, 0, W, H)

  // Header: mark, name, BETA, then the itinerary button and the language switch.
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.roundRect(48, 26, 44, 44, 12)
  ctx.fill()
  ctx.strokeStyle = '#2563eb'
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(60, 40)
  ctx.lineTo(60, 58)
  ctx.lineTo(80, 58)
  ctx.stroke()
  ctx.strokeStyle = '#f97316'
  ctx.beginPath()
  ctx.moveTo(63, 54)
  ctx.lineTo(82, 36)
  ctx.stroke()
  text('Lanvek', 106, 62, `700 30px ${SANS}`, '#ffffff')
  const nameW = ctx.measureText('Lanvek').width
  text('AI', 106 + nameW + 10, 62, `700 30px ${SANS}`, '#7dd3fc')
  pill(106 + nameW + 56, 32, 86, 32, 'rgba(255, 255, 255, 0.16)', 'rgba(255, 255, 255, 0.45)')
  text('BETA', 106 + nameW + 99, 54, `600 15px ${SANS}`, '#e2e8f0', 'center')

  pill(W - 480, 26, 200, 46, '#ffffff')
  text('New itinerary', W - 380, 56, `600 19px ${SANS}`, '#0f172a', 'center')
  pill(W - 262, 26, 214, 46, 'rgba(15, 23, 42, 0.45)', 'rgba(255, 255, 255, 0.25)')
  pill(W - 258, 30, 68, 38, '#ffffff')
  text('EN', W - 224, 56, `600 18px ${SANS}`, '#0f172a', 'center')
  text('RU', W - 155, 56, `600 18px ${SANS}`, '#e2e8f0', 'center')
  text('KK', W - 86, 56, `600 18px ${SANS}`, '#e2e8f0', 'center')

  // Hero copy.
  ctx.save()
  ctx.letterSpacing = '4px'
  text('INTELLIGENT TOUR SELECTION', W / 2, 192, `600 20px ${SANS}`, 'rgba(255, 255, 255, 0.82)', 'center')
  ctx.restore()
  text('Lanvek AI', W / 2, 300, `700 84px ${SANS}`, '#ffffff', 'center')
  text('Your travel', W / 2, 392, `700 84px ${SANS}`, '#a5e9ea', 'center')
  text('package assistant', W / 2, 484, `700 84px ${SANS}`, '#ffffff', 'center')
  text('Intelligent tour selection · indicative package pricing', W / 2, 548, `400 24px ${SANS}`, 'rgba(255, 255, 255, 0.9)', 'center')
  text('(the tariff is confirmed by a manager at booking)', W / 2, 584, `400 24px ${SANS}`, 'rgba(255, 255, 255, 0.9)', 'center')

  pill(W / 2 - 108, 620, 216, 60, '#ffffff')
  text('Start planning', W / 2, 658, `600 24px ${SANS}`, '#0c4a6e', 'center')

  // Three figures from the live page.
  const stats: ReadonlyArray<[string, string]> = [
    ['24/7', 'AI ASSISTANT'],
    ['110', 'HOTELS IN THE CATALOG'],
    ['20', 'DESTINATIONS'],
  ]
  const tileW = 288
  const gap = 24
  const startX = (W - (tileW * 3 + gap * 2)) / 2
  stats.forEach(([value, label], i) => {
    const x = startX + i * (tileW + gap)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)'
    ctx.beginPath()
    ctx.roundRect(x, 724, tileW, 116, 18)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
    ctx.lineWidth = 2
    ctx.stroke()
    text(value, x + tileW / 2, 788, `600 46px ${SANS}`, '#ffffff', 'center')
    ctx.save()
    ctx.letterSpacing = '2px'
    text(label, x + tileW / 2, 820, `500 15px ${SANS}`, 'rgba(255, 255, 255, 0.82)', 'center')
    ctx.restore()
  })

  // Manager note.
  const noteW = tileW * 3 + gap * 2
  const note = ctx.createLinearGradient(startX, 0, startX + noteW, 0)
  note.addColorStop(0, 'rgba(209, 250, 229, 0.95)')
  note.addColorStop(1, 'rgba(224, 242, 254, 0.95)')
  ctx.fillStyle = note
  ctx.beginPath()
  ctx.roundRect(startX, 866, noteW, 62, 31)
  ctx.fill()
  ctx.fillStyle = '#0f766e'
  ctx.beginPath()
  ctx.arc(startX + noteW / 2 - 180, 897, 13, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(startX + noteW / 2 - 186, 897)
  ctx.lineTo(startX + noteW / 2 - 181, 902)
  ctx.lineTo(startX + noteW / 2 - 173, 891)
  ctx.stroke()
  text('Tariff confirmed by a manager', startX + noteW / 2 + 16, 906, `600 22px ${SANS}`, '#0f172a', 'center')

  return toTexture(canvas, maxAnisotropy)
}

/**
 * Display texture for the second project: the welcome screen of the QADAM web app (header,
 * constellation background and hero), matching the DOM panel that expands from it.
 */
export function createQadamScreenTexture(maxAnisotropy: number, scale = textureScale()): CanvasTexture {
  const [c, ctx, canvas] = makeCanvas(1600, 1000, scale)
  const W = c.width
  const H = c.height
  const sans = cssFont('--font-qadam-sans', SANS)
  const mono = cssFont('--font-qadam-mono', MONO)

  const text = (s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'center') => {
    ctx.font = font
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(s, x, y)
  }
  const glow = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 10, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, 'rgba(11, 16, 30, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }

  ctx.fillStyle = '#0B101E'
  ctx.fillRect(0, 0, W, H)
  glow(W * 0.25, H * 0.3, W * 0.5, 'rgba(16, 185, 129, 0.16)')
  glow(W * 0.75, H * 0.65, W * 0.55, 'rgba(99, 102, 241, 0.16)')
  glow(W * 0.5, H * 0.15, W * 0.45, 'rgba(6, 182, 212, 0.14)')

  // Constellation: a fixed, hand-placed set of nodes so every load looks the same.
  const nodes: ReadonlyArray<readonly [number, number, string]> = [
    [90, 210, '#10B981'], [210, 330, '#06B6D4'], [150, 520, '#6366F1'], [320, 640, '#14B8A6'],
    [110, 820, '#F59E0B'], [430, 860, '#06B6D4'], [1290, 180, '#F59E0B'], [1440, 300, '#6366F1'],
    [1360, 520, '#10B981'], [1500, 690, '#06B6D4'], [1230, 800, '#6366F1'], [1420, 900, '#14B8A6'],
    [560, 150, '#06B6D4'], [1050, 140, '#10B981'], [700, 920, '#F59E0B'], [980, 880, '#06B6D4'],
  ]
  ctx.lineWidth = 1.5
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const d = Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1])
      if (d < 260) {
        ctx.strokeStyle = `rgba(14, 165, 233, ${(1 - d / 260) * 0.4})`
        ctx.beginPath()
        ctx.moveTo(nodes[i][0], nodes[i][1])
        ctx.lineTo(nodes[j][0], nodes[j][1])
        ctx.stroke()
      }
    }
  }
  for (const [x, y, color] of nodes) {
    const aura = ctx.createRadialGradient(x, y, 2, x, y, 22)
    aura.addColorStop(0, `${color}66`)
    aura.addColorStop(1, 'rgba(11, 16, 30, 0)')
    ctx.fillStyle = aura
    ctx.beginPath()
    ctx.arc(x, y, 22, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, 6, 0, Math.PI * 2)
    ctx.fill()
  }

  // Header
  ctx.fillStyle = 'rgba(15, 23, 42, 0.6)'
  ctx.fillRect(0, 0, W, 84)
  ctx.fillStyle = 'rgba(20, 184, 166, 0.2)'
  ctx.fillRect(0, 83, W, 2)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.roundRect(34, 22, 40, 40, 8)
  ctx.fill()
  drawQadamMark(ctx, 54, 42, 28, '#1B2440')
  text('QADAM', 92, 54, `700 26px ${mono}`, '#ffffff', 'left')
  ctx.strokeStyle = 'rgba(20, 184, 166, 0.35)'
  ctx.lineWidth = 2
  ctx.fillStyle = 'rgba(20, 184, 166, 0.1)'
  ctx.beginPath()
  ctx.roundRect(196, 28, 104, 30, 15)
  ctx.fill()
  ctx.stroke()
  text('«Қадам»', 248, 49, `500 15px ${mono}`, '#5eead4')
  const button = ctx.createLinearGradient(W - 236, 0, W - 34, 0)
  button.addColorStop(0, '#10b981')
  button.addColorStop(1, '#0d9488')
  ctx.fillStyle = button
  ctx.beginPath()
  ctx.roundRect(W - 236, 20, 202, 46, 9)
  ctx.fill()
  text('Open live site  ›', W - 135, 50, `600 17px ${mono}`, '#ffffff')

  // Hero
  ctx.fillStyle = 'rgba(20, 184, 166, 0.1)'
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.3)'
  ctx.beginPath()
  ctx.roundRect(W / 2 - 150, 250, 300, 52, 26)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#34d399'
  ctx.beginPath()
  ctx.arc(W / 2 - 110, 276, 7, 0, Math.PI * 2)
  ctx.fill()
  text('AI Opportunity Hub', W / 2 + 14, 284, `600 22px ${sans}`, '#5eead4')

  ctx.save()
  ctx.shadowColor = 'rgba(16, 185, 129, 0.35)'
  ctx.shadowBlur = 40
  text('QADAM', W / 2, 480, `900 190px ${sans}`, '#ffffff')
  ctx.restore()

  const intro = [
    'QADAM («Қадам») means "step" in Kazakh. Your direct',
    'platform for global academic grants, internships, and AI',
    'opportunities.',
  ]
  intro.forEach((line, i) => text(line, W / 2, 566 + i * 40, `400 30px ${sans}`, 'rgba(204, 251, 241, 0.9)'))

  const cta = ctx.createLinearGradient(W / 2 - 170, 0, W / 2 + 170, 0)
  cta.addColorStop(0, '#10b981')
  cta.addColorStop(1, '#0d9488')
  ctx.fillStyle = cta
  ctx.beginPath()
  ctx.roundRect(W / 2 - 170, 700, 340, 74, 14)
  ctx.fill()
  text('Open QADAM  ›', W / 2, 748, `600 28px ${mono}`, '#ffffff')

  text('EXPLORE 3 PILLARS', W / 2, 920, `500 16px ${mono}`, '#5eead4')
  ctx.fillStyle = 'rgba(45, 212, 191, 0.7)'
  ctx.beginPath()
  ctx.roundRect(W / 2 - 4, 940, 8, 34, 4)
  ctx.fill()

  return toTexture(canvas, maxAnisotropy)
}

/** Draws the QADAM mark (a Q whose ring rises into an arrow) centred on (cx, cy). */
function drawQadamMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
  // The source SVG uses a 54 unit view box starting at (6, 7.5).
  const k = size / 54
  ctx.save()
  ctx.translate(cx - size / 2 - 6 * k, cy - size / 2 - 7.5 * k)
  ctx.scale(k, k)
  ctx.strokeStyle = color
  ctx.lineWidth = 6
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke(new Path2D('M34.18,15.68 A20,20 0 1 0 49.0,35.0 L49.0,14'))
  ctx.stroke(new Path2D('M41.0,22 L49.0,14 L57.0,22'))
  ctx.stroke(new Path2D('M38 45 L47 54'))
  ctx.restore()
}
