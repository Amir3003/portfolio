import { expect, test, type Page } from '@playwright/test'
import { DWELLS, STORY_RANGE_VH, offsetOfProgress } from '../components/laptop/story-timeline'

/** Scroll position (px) at which the laptop story is at timeline progress `p`; the progress is not linear in scroll. */
const storyY = (geo: { top: number; range: number }, p: number) =>
  Math.round(geo.top + (offsetOfProgress(p) / STORY_RANGE_VH) * geo.range)

const ROUTES = ['/', '/projects/qadam', '/projects/voyage-ai', '/privacy', '/terms', '/refund']

function watch(page: Page) {
  const problems: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  page.on('response', (r) => {
    if (r.status() >= 400 && r.url().startsWith('http://localhost')) problems.push(`${r.status()}: ${r.url()}`)
  })
  return problems
}

// Walks the page top to bottom so scroll-driven sections mount and lazy images load.
async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    const step = Math.round(window.innerHeight * 0.6)
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo({ top: y, behavior: 'instant' })
      await new Promise((r) => setTimeout(r, 60))
    }
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
    await new Promise((r) => setTimeout(r, 400))
  })
}

// A returning visitor has already answered the consent banner, so it does not sit over the page.
test.beforeEach(async ({ page }, info) => {
  // The Lanvek AI panel embeds an external site. Tests must not depend on it, so it is answered with a stub page.
  await page.route('https://lanvek-ai.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Lanvek AI stub</title><body style="font:16px sans-serif;padding:24px">Lanvek AI stub</body>' }),
  )
  if (info.title === 'consent banner') return
  await page.addInitScript(() => localStorage.setItem('consent.analytics.v1', 'denied'))
})

test('consent banner', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' })
  const banner = page.getByRole('region', { name: 'Analytics consent' })
  await expect(banner).toBeVisible()
  await page.getByRole('button', { name: 'Accept analytics' }).click({ trial: true })
  await page.getByRole('button', { name: 'Decline' }).click()
  await expect(banner).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('consent.analytics.v1'))).toBe('denied')
})

for (const route of ROUTES) {
  test(`layout ${route}`, async ({ page }, info) => {
    const problems = watch(page)
    await page.goto(route, { waitUntil: 'networkidle' })
    await scrollThrough(page)

    const m = await page.evaluate(() => {
      const de = document.documentElement
      const vw = de.clientWidth
      const offenders = [...document.querySelectorAll<HTMLElement>('body *')]
        .filter((el) => {
          const r = el.getBoundingClientRect()
          if (r.width === 0 || r.height === 0) return false
          // Ignore anything inside a clipping ancestor.
          for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
            const o = getComputedStyle(p)
            if (/(hidden|clip|auto|scroll)/.test(o.overflowX)) return false
          }
          return r.right > vw + 1 || r.left < -1
        })
        .slice(0, 10)
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`)
      const bodyStyle = getComputedStyle(document.body)
      return {
        scrollWidth: de.scrollWidth,
        innerWidth: window.innerWidth,
        scrollHeight: de.scrollHeight,
        innerHeight: window.innerHeight,
        scrollY: window.scrollY,
        overflowY: [getComputedStyle(de).overflowY, bodyStyle.overflowY],
        offenders,
      }
    })

    expect.soft(m.scrollWidth, `horizontal overflow: ${m.offenders.join(', ')}`).toBeLessThanOrEqual(m.innerWidth)
    expect.soft(m.overflowY.includes('hidden'), 'page scroll locked').toBe(false)
    if (m.scrollHeight > m.innerHeight) {
      expect.soft(m.scrollY, 'page could not reach the bottom').toBeGreaterThanOrEqual(m.scrollHeight - m.innerHeight - 2)
    }

    // The last content in the footer must not sit under a fixed or sticky layer.
    const footerBlocked = await page.evaluate(() => {
      const f = [...document.querySelectorAll('footer')].pop()
      if (!f) return null
      const items = [...f.querySelectorAll<HTMLElement>('a, button, p')].filter((e) => e.getBoundingClientRect().height > 0)
      const last = items[items.length - 1]
      if (!last) return null
      const r = last.getBoundingClientRect()
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return hit && (last === hit || last.contains(hit)) ? null : `${hit?.tagName}.${hit?.className}`
    })
    expect.soft(footerBlocked, 'footer covered by').toBeNull()

    if (route === '/') {
      // A CSS filter on the drifting cloud layers is re-run every frame and made the end of the
      // page stutter on phones: the tints must stay baked into bitmaps.
      const filters = await page.evaluate(() => [...document.querySelectorAll('.sky__drift')].map((e) => getComputedStyle(e).filter))
      expect.soft(filters.length, 'cloud layers present').toBeGreaterThan(0)
      expect.soft(filters.filter((f) => f !== 'none'), 'cloud layers with a CSS filter').toEqual([])
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.waitForTimeout(400)
      await page.screenshot({ path: `/tmp/portfolio-${info.project.name}.png`, fullPage: true })
    }
    expect.soft(problems, 'console / network errors').toEqual([])
  })

  test(`hit targets ${route}`, async ({ page }) => {
    await page.goto(route, { waitUntil: 'networkidle' })
    await scrollThrough(page)
    const targets = page.locator('a[href], button, [role="button"], [role="switch"], [role="tab"], summary')
    const count = await targets.count()
    const blocked: string[] = []
    for (let i = 0; i < count; i++) {
      const el = targets.nth(i)
      if (!(await el.isVisible())) continue
      // Visually hidden helpers (the skip link) only appear on focus.
      const box = await el.boundingBox()
      if (!box || box.width <= 1 || box.height <= 1) continue
      const label = ((await el.getAttribute('aria-label')) || (await el.innerText()).trim() || (await el.getAttribute('href')) || '').slice(0, 50)
      try {
        await el.scrollIntoViewIfNeeded({ timeout: 2000 })
        await el.click({ trial: true, timeout: 2500 })
      } catch (e) {
        const msg = String(e)
        const why = msg.match(/<[^>]+> (?:from <[^>]+> subtree )?intercepts pointer events/)?.[0] ?? msg.split('\n')[0]
        blocked.push(`${label} -> ${why}`)
      }
    }
    expect(blocked, `blocked targets on ${route}`).toEqual([])
  })
}

// Phones: in the story the project screen is a landscape rectangle just wider than the laptop,
// with the full screen button under it, and full screen hides the site header.
test('phone project screens', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'phone layout only')
  await page.addInitScript(() => localStorage.setItem('consent.analytics.v1', 'denied'))
  await page.goto('/', { waitUntil: 'networkidle' })
  const geo = await page.evaluate(() => {
    const st = [...document.querySelectorAll<HTMLElement>('div')].find((d) => d.style.height.endsWith('vh') && d.children.length)!
    const r = st.getBoundingClientRect()
    return { top: r.top + scrollY, range: r.height - innerHeight }
  })
  for (const [id, p, label] of [['voyage-panel', 0.64, 'Lanvek AI'], ['qadam-panel', 0.83, 'QADAM']] as const) {
    for (const q of [0.3, 0.45, 0.55, p]) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), storyY(geo, q))
      await page.waitForTimeout(500)
    }
    const box = await page.locator(`#${id}`).boundingBox()
    expect(box, `${label} panel visible`).not.toBeNull()
    expect(box!.width, `${label} panel width`).toBeGreaterThan(360)
    expect(box!.width, `${label} panel fits the screen`).toBeLessThanOrEqual(390)
    expect(box!.height, `${label} panel is a landscape rectangle, not a tall card`).toBeLessThan(box!.width)
    const open = page.getByRole('button', { name: new RegExp(`Open ${label}`) })
    const pill = await open.boundingBox()
    expect(pill!.y, 'button sits under the screen').toBeGreaterThanOrEqual(box!.y + box!.height)
    await open.tap()
    await expect(page.locator('html[data-panel-open]')).toHaveCount(1)
    await expect(page.locator('.site-header')).toBeHidden()
    await page.getByRole('button', { name: /Close/ }).tap()
    await expect(page.locator('html[data-panel-open]')).toHaveCount(0)
  }
})

test('Lanvek AI is branded and embedded from the allowed origin', async ({ page }) => {
  const response = await page.goto('/', { waitUntil: 'networkidle' })
  expect(response!.headers()['content-security-policy'], 'CSP allows only the Lanvek frame').toContain("frame-src 'self' https://lanvek-ai.com")
  await expect(page.getByRole('navigation', { name: 'Primary' })).toContainText('Lanvek AI')
  await expect(page.getByRole('navigation', { name: 'Primary' })).not.toContainText('Voyage')
  const frame = page.locator('#voyage-panel iframe')
  // Not requested until the story reaches the panel.
  await expect(frame).not.toHaveAttribute('src', /.+/)
  await page.evaluate(() => {
    const st = [...document.querySelectorAll<HTMLElement>('div')].find((d) => d.style.height.endsWith('vh') && d.children.length)!
    window.scrollTo({ top: st.getBoundingClientRect().top + window.scrollY + 200, behavior: 'instant' })
  })
  await expect(frame).toHaveAttribute('src', 'https://lanvek-ai.com')
  await expect(page.locator('#voyage-panel')).toContainText('lanvek-ai.com')
  await expect(page.locator('body')).not.toContainText('onrender.com')
})

// The live page inside the Lanvek AI panel must survive a stray scroll tick: once the panel is fully
// open, scrolling the page back up keeps it open for a deliberate distance (hysteresis), and the
// embedded page is never remounted or reflowed on the way.
async function openLanvekPanel(page: Page) {
  await page.goto('/', { waitUntil: 'networkidle' })
  const geo = await page.evaluate(() => {
    const st = [...document.querySelectorAll<HTMLElement>('div')].find((d) => d.style.height.endsWith('vh') && d.children.length)!
    const r = st.getBoundingClientRect()
    return { top: r.top + scrollY, range: r.height - innerHeight }
  })
  const at = (p: number) => storyY(geo, p)
  for (const q of [0.3, 0.45, 0.55, 0.625]) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), at(q))
    await page.waitForTimeout(450)
  }
  await page.evaluate(() => {
    ;(window as unknown as { __frame: Element | null }).__frame = document.querySelector('#voyage-panel iframe')
  })
  return { at }
}

const panelState = (page: Page) =>
  page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('#voyage-panel')!
    const s = getComputedStyle(el)
    return { w: Math.round(el.getBoundingClientRect().width), op: Number(s.opacity), vis: s.visibility, pe: s.pointerEvents }
  })

test('Lanvek AI panel stays open on a small scroll back', async ({ page }) => {
  await openLanvekPanel(page)
  const open = await panelState(page)
  expect(open.pe, 'interactive once fully open').toBe('auto')
  for (const dy of [-2, -100, -100]) {
    await page.evaluate((d) => window.scrollBy({ top: d, behavior: 'instant' }), dy)
    await page.waitForTimeout(450)
    const now = await panelState(page)
    expect(now, `after scrolling ${dy}px the panel is unchanged`).toEqual(open)
  }
  expect(
    await page.evaluate(() => (window as unknown as { __frame: Element | null }).__frame === document.querySelector('#voyage-panel iframe')),
    'the live page is not remounted',
  ).toBe(true)

  // A deliberate scroll back does return to the 3D laptop.
  await page.evaluate(() => window.scrollBy({ top: -420, behavior: 'instant' }))
  await page.waitForTimeout(500)
  expect((await panelState(page)).vis).toBe('hidden')
})

test('Lanvek AI: Back to 3D returns to the laptop', async ({ page }, info) => {
  const { at } = await openLanvekPanel(page)
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), at(0.64))
  await page.waitForTimeout(500)
  const back = page.getByRole('button', { name: /Back to 3D/ })
  if (info.project.name === 'mobile') {
    await expect(back, 'phones use the full screen button instead').toBeHidden()
    return
  }
  const before = await page.evaluate(() => window.scrollY)
  await back.click()
  await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5000 }).toBeLessThan(before - 300)
  await expect.poll(async () => (await panelState(page)).vis, { timeout: 5000 }).toBe('hidden')
})

test('Lanvek AI: the embedded page keeps its layout width when the window shrinks', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'desktop windows only')
  await openLanvekPanel(page)
  const widths: number[] = []
  for (const w of [1200, 1024, 800]) {
    await page.setViewportSize({ width: w, height: 900 })
    await page.waitForTimeout(500)
    const geo = await page.evaluate(() => {
      const st = [...document.querySelectorAll<HTMLElement>('div')].find((d) => d.style.height.endsWith('vh') && d.children.length)!
      const r = st.getBoundingClientRect()
      return { top: r.top + scrollY, range: r.height - innerHeight }
    })
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), storyY(geo, 0.64))
    await page.waitForTimeout(600)
    const m = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('#voyage-panel')!
      return { frame: el.querySelector('iframe')!.offsetWidth, shown: Math.round(el.getBoundingClientRect().width) }
    })
    widths.push(m.frame)
    expect(m.shown, `panel scales to fit a ${w}px window`).toBeLessThanOrEqual(w)
  }
  expect(new Set(widths).size, 'iframe CSS width does not change between window sizes').toBe(1)
})

// The parking zones: each project panel stays fully open (scale 1, opacity 1, interactive) over a
// stretch of scroll (about 400px), so a wheel on inertia does not carry the reader out of it, and the
// nav links land in the middle of that stretch.
async function storyGeometry(page: Page) {
  return page.evaluate(() => {
    const st = [...document.querySelectorAll<HTMLElement>('div')].find((d) => d.style.height.endsWith('vh') && d.children.length)!
    const r = st.getBoundingClientRect()
    return { top: r.top + scrollY, range: r.height - innerHeight }
  })
}

const openState = (page: Page, id: string) =>
  page.evaluate((id) => {
    const el = document.querySelector<HTMLElement>('#' + id)!
    const s = getComputedStyle(el)
    return { w: Math.round(el.getBoundingClientRect().width), op: Number(s.opacity), vis: s.visibility, pe: s.pointerEvents, clip: el.style.clipPath }
  }, id)

for (const [id, label, dwell] of [['voyage-panel', 'Lanvek AI', 0], ['qadam-panel', 'QADAM', 1]] as const) {
  test(`${label}: wide parking zone, nav link lands in its middle`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('consent.analytics.v1', 'denied'))
    await page.goto('/', { waitUntil: 'networkidle' })
    const geo = await storyGeometry(page)
    const at = DWELLS[dwell].at

    // Scan the scroll in 20px steps around the zone and measure how long the panel stays fully open.
    const from = storyY(geo, at) - 900
    const to = storyY(geo, at) + 900
    for (const q of [0.3, 0.45, 0.55]) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), storyY(geo, q))
      await page.waitForTimeout(450)
    }
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), from)
    await page.waitForTimeout(500)
    const rows: Array<{ y: number; open: boolean; w: number }> = []
    for (let y = from; y <= to; y += 20) {
      await page.evaluate(
        (v) =>
          new Promise<void>((done) => {
            window.scrollTo({ top: v, behavior: 'instant' })
            // Two frames: the story loop has surely run once on the new position.
            requestAnimationFrame(() => requestAnimationFrame(() => done()))
          }),
        y,
      )
      const s = await openState(page, id)
      rows.push({ y, w: s.w, open: s.vis === 'visible' && s.op === 1 && s.pe === 'auto' && s.clip === 'none' })
    }
    const widest = Math.max(...rows.filter((r) => r.open).map((r) => r.w))
    const open = rows.filter((r) => r.open && r.w >= widest - 1)
    const length = open[open.length - 1].y - open[0].y
    expect(open.length * 20 - 20, 'the open stretch is contiguous').toBeGreaterThanOrEqual(length - 20)
    // Long enough that inertia does not carry the reader out, short enough that the first
    // deliberate scroll from the margin shows a response (about 400px, 200px either side of the middle).
    expect(length, `${label} stays fully open and interactive over about 400px of scroll`).toBeGreaterThanOrEqual(360)
    expect(length, `${label} parking zone is not longer than about 460px`).toBeLessThanOrEqual(460)

    // The nav link puts the page in the middle of the zone, fully open, with the page inside focused.
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), Math.round(geo.top - 300))
    await page.waitForTimeout(400)
    await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: label, exact: true }).click()
    await expect.poll(() => page.evaluate(() => Math.round(scrollY)), { timeout: 6000, intervals: [400] }).toBeGreaterThan(from)
    await page.waitForTimeout(2500)
    const landed = await page.evaluate(() => Math.round(scrollY))
    const middle = Math.round((open[0].y + open[open.length - 1].y) / 2)
    expect(Math.abs(landed - middle), `${label} link lands within 60px of the middle of its zone`).toBeLessThanOrEqual(60)
    const now = await openState(page, id)
    expect(now.op).toBe(1)
    expect(now.pe).toBe('auto')
    expect(now.clip).toBe('none')
    if (id === 'voyage-panel') {
      await expect.poll(() => page.evaluate(() => document.activeElement?.tagName), 'keyboard focus is in the live page').toBe('IFRAME')
    }
  })
}

test('Lanvek AI: the wheel over the open panel never reaches the 3D scene', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'mouse wheel, desktop only')
  // A framed page that is scrolled to its top or bottom hands the next wheel tick to the page behind it.
  await page.route('https://lanvek-ai.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><style>html,body{margin:0}</style><div style="height:2200px;background:linear-gradient(#dff3f0,#eaf1ff)">tall page</div>' }),
  )
  await page.addInitScript(() => localStorage.setItem('consent.analytics.v1', 'denied'))
  await page.goto('/', { waitUntil: 'networkidle' })
  const geo = await storyGeometry(page)
  for (const q of [0.2, 0.5]) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), storyY(geo, q))
    await page.waitForTimeout(400)
  }
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Lanvek AI', exact: true }).click()
  await page.waitForTimeout(3500)
  const start = await page.evaluate(() => Math.round(scrollY))
  const box = (await page.locator('#voyage-panel').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.locator('html')).toHaveAttribute('data-panel-hover', '')
  const wheel = async (dy: number, n: number) => {
    for (let i = 0; i < n; i++) {
      await page.mouse.wheel(0, dy)
      await page.waitForTimeout(60)
    }
    await page.waitForTimeout(700)
    return page.evaluate(() => Math.round(scrollY))
  }
  expect(await wheel(-120, 8), 'ticks up at the top of the framed page').toBe(start)
  await wheel(120, 25)
  expect(await wheel(120, 12), 'ticks down past its bottom').toBe(start)

  // Outside the panel the page scrolls as usual.
  await page.mouse.move(8, 450)
  await expect(page.locator('html')).not.toHaveAttribute('data-panel-hover', '')
  expect(await wheel(120, 6), 'ticks on the side margin scroll the page').toBeGreaterThan(start + 200)
})

// The first wheel tick must count: inside the open panel, and back out on the margin. Lenis turns
// iframes off while it smooth scrolls, which used to swallow the first ticks over the panel.
test('Lanvek AI: the first wheel tick counts, in the panel and out of it', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'mouse wheel, desktop only')
  await page.route('https://lanvek-ai.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><style>html,body{margin:0}</style><div style="height:6000px;background:linear-gradient(#dff3f0,#eaf1ff)">tall page</div>' }),
  )
  await page.addInitScript(() => localStorage.setItem('consent.analytics.v1', 'denied'))
  await page.goto('/', { waitUntil: 'networkidle' })
  const geo = await storyGeometry(page)
  for (const q of [0.2, 0.5]) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), storyY(geo, q))
    await page.waitForTimeout(400)
  }
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Lanvek AI', exact: true }).click()
  await page.waitForTimeout(3500)
  const frame = page.frames().find((f) => f.url().includes('lanvek'))!
  const inner = () => frame.evaluate(() => Math.round(scrollY))
  const outer = () => page.evaluate(() => Math.round(scrollY))
  const box = (await page.locator('#voyage-panel').boundingBox())!
  const overflowBefore = await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)

  // Scroll the page on the margin, then go straight into the panel while the smooth scroll is still running.
  await page.mouse.move(8, 450)
  await page.waitForTimeout(300)
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(0, 100)
    await page.waitForTimeout(40)
  }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(30)
  const heldAt = await outer()
  const i0 = await inner()
  await page.mouse.wheel(0, 100)
  await page.waitForTimeout(600)
  expect((await inner()) - i0, 'the first tick over the panel scrolls the live page').toBeGreaterThanOrEqual(90)
  expect(Math.abs((await outer()) - heldAt), 'the page behind stops where it was when the pointer entered').toBeLessThanOrEqual(2)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'the page scroll style is never changed').toBe(overflowBefore)

  // And straight back out: the first tick on the margin moves the page.
  const o1 = await outer()
  await page.mouse.move(8, 450)
  await page.waitForTimeout(30)
  await page.mouse.wheel(0, 100)
  await page.waitForTimeout(900)
  expect((await outer()) - o1, 'the first tick on the margin moves the page').toBeGreaterThanOrEqual(90)
})

// Contact section: the personal tag stays as it was, the gold tag is the shared WORK tag with the
// two freelance profiles and a link to each project; no QADAM social accounts.
test('contact: personal tag and WORK tag', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' })
  const contact = page.locator('#contact')
  await contact.scrollIntoViewIfNeeded()
  await expect(contact.getByRole('heading', { level: 2, name: 'Get in touch.' })).toBeVisible()
  await expect(contact).toContainText('explore my projects')
  await expect(contact).toContainText('Freelance.kz and Freelancer')

  const work = contact.locator('section[aria-labelledby="contact-group-1"]')
  await expect(work.getByRole('heading', { level: 3 })).toHaveText(/^work$/i)
  const links = work.getByRole('link')
  await expect(links).toHaveCount(4)
  const rows = await links.evaluateAll((els) =>
    els.map((a) => ({ label: a.querySelector('span')?.textContent?.trim(), handle: a.querySelectorAll('span span')[0]?.textContent?.trim(), href: (a as HTMLAnchorElement).href })),
  )
  expect(rows).toEqual([
    { label: 'Freelance.kz', handle: 'freelance.kz', href: 'https://freelance.kz/profile/3oad0w6' },
    { label: 'Freelancer', handle: 'AmirNagiev', href: 'https://www.freelancer.com/u/AmirNagiev' },
    { label: 'Lanvek AI', handle: 'lanvek-ai.com', href: 'https://lanvek-ai.com/' },
    { label: 'QADAM', handle: 'qadamhub.com', href: 'https://www.qadamhub.com/' },
  ])
  await expect(work).toContainText(/AN 2029 · WORK/i)

  // Nothing of the old QADAM tag is left in the section.
  for (const gone of [/joinqadamhub/i, /@qadamhub/i, /QDM/i, /Work · QADAM/i, /work accounts/i]) {
    await expect(contact, `no ${gone}`).not.toContainText(gone)
  }

  // The personal tag is untouched.
  const personal = contact.locator('section[aria-labelledby="contact-group-0"]')
  await expect(personal.getByRole('heading', { level: 3 })).toHaveText(/^personal$/i)
  await expect(personal).toContainText('@ijustwannaw1n')
  await expect(personal).toContainText(/AN 2029 · PERSONAL/i)
  await expect(personal.getByRole('link')).toHaveCount(5)
})

// The boarding pass is about my own trip: its foil strip names the flight, not a project.
test('hero boarding pass: foil strip is about the flight, not QADAM', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' })
  const foil = page.locator('.tk-foil')
  await expect(foil).toHaveCount(1)
  const text = (await foil.textContent()) ?? ''
  expect(text).toContain('THE NEXT STEP · NQZ → NRT · 2029')
  expect(text).not.toMatch(/QADAM/i)
  await expect(page.locator('#top').getByText(/QADAM/i), 'the hero never mentions QADAM').toHaveCount(0)
})

// The QADAM case page links to the project site only; the project's social accounts are gone.
test('QADAM case page: only the project site link', async ({ page }) => {
  await page.goto('/projects/qadam', { waitUntil: 'networkidle' })
  const header = page.locator('main header').first()
  const external = header.locator('a[target="_blank"]')
  await expect(external).toHaveCount(1)
  await expect(external).toHaveText(/Open QADAM/)
  await expect(external).toHaveAttribute('href', 'https://www.qadamhub.com')
  await expect(page.locator('body')).not.toContainText(/joinqadamhub|@qadamhub/i)
  await expect(page.locator('a[href*="instagram.com"], a[href*="tiktok.com"]')).toHaveCount(0)
})
