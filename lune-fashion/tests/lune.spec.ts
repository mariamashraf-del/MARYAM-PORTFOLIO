import { expect, test as base } from '@playwright/test'
import { collections } from '../src/data/collections'
import { pieces } from '../src/data/pieces'

// Every test fails if the page logs an error or a request fails.
const test = base.extend<{ clean: void }>({
  clean: [async ({ page }, use) => {
    const problems: string[] = []
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()) })
    page.on('pageerror', (e) => problems.push(e.message))
    page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`) })
    await use()
    expect(problems).toEqual([])
  }, { auto: true }],
})

const routes = ['/', '/collections', '/pieces', '/story', '/editorial', '/contact',
  ...collections.map((c) => `/collections/${c.slug}`), ...pieces.map((p) => `/pieces/${p.slug}`)]

test('every page renders, has one h1, fits the screen and links only to real pages', async ({ page }) => {
  test.setTimeout(90_000)
  const seen = new Set<string>()
  for (const route of routes) {
    await page.goto(route)
    await expect(page.locator('h1'), route).toHaveCount(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${route} overflows`).toBeLessThanOrEqual(0)
    const cut = await page.locator('h1, h2, h3, main a, main button').evaluateAll((all) => all.filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1 && !el.closest('[role=group]')).map((el) => el.textContent))
    expect(cut, `${route} has content past the right edge`).toEqual([])
    for (const href of await page.locator('a').evaluateAll((all) => all.map((a) => a.getAttribute('href') ?? ''))) seen.add(href)
  }
  const internal = [...seen].filter((h) => !/^(mailto|tel):/.test(h)).map((h) => h.split('?')[0])
  for (const href of internal) expect(routes, `link to ${href}`).toContain(href)
})

test('hero phases change the picture, text and link', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('tab', { name: 'Full Moon' })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('tab', { name: 'New Moon' }).click()
  await expect(page.getByRole('tabpanel')).toContainText('sheer blouse')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'Crescent' })).toBeFocused()
  await page.getByRole('link', { name: 'View Crescent' }).click()
  await expect(page).toHaveURL('/collections/crescent')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Crescent')
})

test('home showcase switches between views', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByText('Three horn buttons')).toBeVisible()
  await expect(page.getByRole('img', { name: /lower half of the camel coat/ })).toBeVisible()
})

test('navigation menus open, close and lead somewhere', async ({ page, isMobile }) => {
  await page.goto('/story')
  const trigger = page.getByRole('button', { name: isMobile ? /Menu|Close/ : 'Collections' })
  await trigger.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await expect(trigger).toBeFocused()
  await trigger.click()
  await page.getByRole('banner').getByRole('link', { name: /Half Moon/ }).click()
  await expect(page).toHaveURL('/collections/half')
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('pieces filter by type and collection, and recover from no results', async ({ page }) => {
  await page.goto('/pieces')
  await expect(page.getByRole('status')).toHaveText(`${pieces.length} pieces`)
  await page.getByRole('button', { name: 'Knitwear' }).click()
  await expect(page.getByRole('article')).toHaveCount(pieces.filter((p) => p.category === 'Knitwear').length)
  await page.getByRole('combobox', { name: 'Collection' }).selectOption('half')
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.reload()
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByRole('button', { name: 'Dresses and skirts' }).click()
  await expect(page.getByText('Nothing matches both filters')).toBeVisible()
  await page.getByRole('button', { name: 'Show all pieces' }).click()
  await expect(page.getByRole('article')).toHaveCount(pieces.length)
})

test('asking about a piece requires a size and prefills the form', async ({ page }) => {
  await page.goto('/pieces/long-coat')
  await page.getByRole('button', { name: 'Ask about this piece' }).click()
  await expect(page.getByRole('alert')).toContainText('Choose a size')
  await page.getByRole('radio', { name: 'M', exact: true }).check()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', { name: 'Ask about this piece' }).click()
  await expect(page.getByLabel('Piece', { exact: true })).toHaveValue('long-coat')
  await expect(page.getByLabel('Size (optional)')).toHaveValue('M')
  await expect(page.getByLabel('Message')).toHaveValue('Is the Long Coat available in size M?')
})

test('contact form validates, confirms and saves', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-10T10:00:00')) // a Wednesday
  await page.goto('/contact?topic=appointment')
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByLabel('Name')).toBeFocused()
  await expect(page.getByText('Enter your name.')).toBeVisible()
  await page.getByLabel('Name').fill('Sara Ali')
  await page.getByLabel('Email').fill('sara@')
  await expect(page.getByText('Enter an email address like')).toBeVisible()
  await page.getByLabel('Email').fill('sara@example.com')
  await page.getByLabel('Message').fill('I would like to try the coats.')
  await page.getByLabel('Preferred day').fill('2026-06-09')
  await expect(page.getByText('from tomorrow onwards')).toBeVisible()
  await page.getByLabel('Preferred day').fill('2026-06-14')
  await expect(page.getByText('closed on Sunday and Monday')).toBeVisible()
  await page.getByLabel('Preferred day').fill('2026-06-12')
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByRole('heading', { name: 'Thank you, Sara Ali' })).toBeFocused()
  await expect(page.getByText('Friday 12 June')).toBeVisible()
  await expect(page.getByText('was not sent to anyone')).toBeVisible()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lune:enquiries')!))
  expect(saved).toHaveLength(1)
  expect(saved[0]).toMatchObject({ topic: 'appointment', date: '2026-06-12' })
})

test('unknown addresses show a way back', async ({ page }) => {
  for (const path of ['/nope', '/pieces/nope', '/collections/nope']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page isn’t here')
  }
  await page.getByRole('link', { name: 'See current pieces' }).click()
  await expect(page).toHaveURL('/pieces')
})
