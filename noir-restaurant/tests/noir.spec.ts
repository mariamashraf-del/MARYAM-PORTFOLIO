import { expect, test as base, type Page } from '@playwright/test'
import { gallery } from '../src/data/gallery'
import { dishes, filterDishes, getDish } from '../src/data/menu'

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

const routes = ['/', '/menu', '/about', '/gallery', '/reserve', '/visit']
const all = { course: null, diet: null, glutenFree: false, nutFree: false, search: '' }
const items = (page: Page) => page.getByRole('main').locator('li > button[aria-haspopup=dialog]')
/** Radios are covered by their labels, so they are chosen the way a person would: by clicking the label. */
const pick = (page: Page, name: string) => page.getByRole('radio', { name, exact: true }).check({ force: true })

test('menu data is consistent', () => {
  for (const d of dishes) {
    if (d.pairing) expect(getDish(d.pairing)?.course, d.slug).toBe('Drinks')
    if (d.diet) expect(d.allergens.filter((a) => a === 'Fish' || a === 'Shellfish'), d.slug).toEqual([])
    if (d.diet === 'vegan') expect(d.allergens.filter((a) => a === 'Dairy' || a === 'Egg'), d.slug).toEqual([])
  }
  expect(new Set(dishes.map((d) => d.slug)).size).toBe(dishes.length)
})

test('every page renders, has one h1, fits the screen and links only to real pages', async ({ page }) => {
  for (const route of routes) {
    await page.goto(route)
    await expect(page.locator('h1'), route).toHaveCount(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${route} overflows`).toBeLessThanOrEqual(0)
    const hrefs = await page.locator('a').evaluateAll((a) => a.map((x) => x.getAttribute('href') ?? ''))
    for (const h of hrefs.filter((x) => !/^(mailto|tel):/.test(x))) expect(routes, `link to ${h}`).toContain(h.split(/[?#]/)[0])
  }
})

test('menu filters combine, survive a reload and can be cleared', async ({ page }) => {
  await page.goto('/menu')
  await expect(items(page)).toHaveCount(dishes.length)
  await page.getByRole('button', { name: 'Mains', exact: true }).click()
  await expect(items(page)).toHaveCount(filterDishes(dishes, { ...all, course: 'Mains' }).length)
  await page.getByRole('button', { name: 'Vegan', exact: true }).click()
  await expect(items(page)).toHaveCount(2)
  await page.reload()
  await expect(items(page)).toHaveCount(2)
  await page.getByRole('searchbox').fill('quinoa')
  await expect(items(page)).toHaveCount(1)
  await page.getByRole('searchbox').fill('lobster')
  await expect(page.getByText('Nothing on the menu fits that')).toBeVisible()
  await page.getByRole('button', { name: 'Clear all filters' }).click()
  await expect(items(page)).toHaveCount(dishes.length)
  await page.getByRole('button', { name: 'No nuts' }).click()
  await page.getByRole('button', { name: 'No gluten' }).click()
  await expect(items(page)).toHaveCount(filterDishes(dishes, { ...all, nutFree: true, glutenFree: true }).length)
})

test('a dish opens with its details, leads to its pairing and closes', async ({ page }) => {
  await page.goto('/menu')
  await page.getByRole('button', { name: /Cast-iron Steak/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Cast-iron Steak' })
  await expect(dialog).toContainText('EGP 890')
  await expect(page).toHaveURL(/dish=steak/)
  await dialog.getByRole('button', { name: 'Smoked Orange' }).click()
  await expect(page.getByRole('dialog', { name: 'Smoked Orange' })).toContainText('EGP 150')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).not.toHaveURL(/dish=/)
  await page.goto('/menu?dish=brownie')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('home signature dishes and quick reservation work', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-10T10:00:00'))
  await page.goto('/')
  await page.getByRole('button', { name: /Pan Prawns/ }).click()
  await expect(page.getByRole('dialog', { name: 'Pan Prawns' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByLabel('Guests').selectOption('5')
  await page.getByLabel('Day').fill('2026-06-12')
  await page.getByRole('button', { name: 'See free tables' }).click()
  await expect(page).toHaveURL(/\/reserve\?date=2026-06-12&guests=5/)
  await expect(page.getByRole('radio', { name: '5', exact: true })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Friday 12 June' })).toBeChecked()
  await expect(page.getByRole('radio', { name: /^13:00/ })).toHaveCount(1)
})

test('reservation: closed days, validation, confirmation, change and cancel', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-10T19:10:00')) // a Wednesday evening
  await page.goto('/reserve')
  await expect(page.getByRole('radio', { name: 'Monday 15 June, closed' })).toBeDisabled()

  await page.getByRole('button', { name: 'Reserve the table' }).click()
  for (const text of ['Choose a day.', 'Enter the name', 'at least 8 digits', 'Enter an email']) await expect(page.getByText(text)).toBeVisible()

  await pick(page, 'Wednesday 10 June')
  await expect(page.getByRole('radio', { name: /^20:00/ })).toHaveCount(0) // needs an hour's notice
  await expect(page.getByRole('radio', { name: /^20:30/ })).toHaveCount(1)

  await page.getByLabel('Or a later date').fill('2026-06-29')
  await expect(page.getByText('We are closed on Mondays')).toBeVisible()

  await pick(page, '4')
  await pick(page, 'Saturday 13 June')
  const slot = page.locator('input[name=time]:enabled').first()
  const time = await slot.inputValue()
  await slot.check({ force: true })
  await page.getByLabel('Name for the table').fill('Omar Hassan')
  await page.getByLabel('Phone').fill('0100 555 0123')
  await page.getByLabel('Email').fill('omar@example.com')
  await page.getByLabel('Allergies or requests').fill('One nut allergy')
  await page.getByRole('button', { name: 'Reserve the table' }).click()

  await expect(page.getByRole('heading', { name: 'Your table is booked, Omar' })).toBeFocused()
  for (const text of ['Saturday 13 June', time, 'One nut allergy']) await expect(page.getByRole('main').getByText(text).first()).toBeVisible()
  const reference = await page.getByText(/^N[A-Z0-9]{5}$/).textContent()

  await page.reload()
  await page.getByRole('button', { name: 'Change booking' }).click()
  await expect(page.getByLabel('Name for the table')).toHaveValue('Omar Hassan')
  await pick(page, '2')
  await pick(page, 'Sunday 14 June')
  await page.locator('input[name=time]:enabled').first().check({ force: true })
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText(reference!)).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('noir:booking')!))).toMatchObject({ guests: 2, date: '2026-06-14', name: 'Omar Hassan' })

  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('button', { name: 'Keep the table' }).click()
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByText('Your booking is cancelled')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('noir:booking'))).toBeNull()
})

test('sittings that are full cannot be chosen', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-10T10:00:00'))
  await page.goto('/reserve?guests=8&date=2026-06-12')
  await expect(page.getByRole('radio', { name: /, full$/ }).first()).toBeDisabled()
})

test('gallery filters and lightbox', async ({ page }) => {
  await page.goto('/gallery')
  await page.getByRole('button', { name: 'Kitchen', exact: true }).click()
  const kitchen = gallery.filter((g) => g.scene === 'Kitchen')
  await expect(items(page)).toHaveCount(kitchen.length)
  await items(page).first().click()
  const box = page.getByRole('dialog')
  await expect(box).toContainText(`1 of ${kitchen.length}`)
  await box.getByRole('button', { name: 'Next' }).click()
  await expect(box).toContainText(`2 of ${kitchen.length}`)
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(box).toContainText(`${kitchen.length} of ${kitchen.length}`)
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
})

test('visit form validates and is honest about being a demo', async ({ page }) => {
  await page.goto('/visit')
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByLabel('Name')).toBeFocused()
  await page.getByLabel('Name').fill('Laila')
  await page.getByLabel('Email').fill('laila@example.com')
  await page.getByLabel('Message').fill('Dinner for twenty in July.')
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByText('your message was not sent')).toBeVisible()
})

test('navigation works on this screen size, and unknown pages offer a way back', async ({ page, isMobile }) => {
  await page.goto('/nope')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('isn’t on tonight')
  if (isMobile) {
    await page.getByRole('button', { name: 'More' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden()
    await page.getByRole('button', { name: 'More' }).click()
  }
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Gallery' }).click()
  await expect(page).toHaveURL('/gallery')
  if (isMobile) {
    await page.getByRole('navigation', { name: 'Quick actions' }).getByRole('link', { name: 'Reserve a table' }).click()
    await expect(page).toHaveURL('/reserve')
  }
})
