import { test as base, expect, type Page } from '@playwright/test'

/** Any console error or warning, page error or failed request fails the test. */
const test = base.extend<{ clean: void }>({
  clean: [async ({ page }, use) => {
    const problems: string[] = []
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()) })
    page.on('pageerror', (e) => problems.push(String(e)))
    page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`) })
    await use()
    expect(problems).toEqual([])
  }, { auto: true }],
})

const bagButton = (page: Page) => page.getByRole('banner').getByRole('button', { name: /^Bag/ })
const drawer = (page: Page) => page.getByRole('dialog', { name: 'Your bag' })

async function addFromPage(page: Page, slug: string) {
  await page.goto(`/product/${slug}`)
  await page.getByRole('button', { name: /^Add to bag, / }).click()
  await expect(drawer(page)).toBeVisible()
}

async function fillAddress(page: Page) {
  await page.getByLabel('Email').fill('layla@example.com')
  await page.getByLabel('Phone').fill('+20 100 555 0142')
  await page.getByLabel('Full name').fill('Layla Hassan')
  await page.getByLabel('Country').selectOption('Egypt')
  await page.getByLabel('City').fill('Cairo')
  await page.getByLabel('Street and building').fill('14 Brazil Street')
}

test('every page opens, fits the screen and loads its images', async ({ page }) => {
  for (const path of ['/', '/shop', '/categories', '/categories/treat', '/product/cloud-day-cream', '/wishlist', '/cart', '/checkout', '/order/none', '/help', '/nothing-here', '/product/nothing', '/categories/nothing']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0)
    const broken = await page.evaluate(async () => {
      const images = [...document.images]
      images.forEach((i) => { i.loading = 'eager' })
      await Promise.all(images.map((i) => i.decode().catch(() => {})))
      return images.filter((i) => !i.naturalWidth).map((i) => i.src)
    })
    expect(broken, path).toEqual([])
  }
})

test('every link inside the shop leads to a real page', async ({ page }) => {
  const seen = new Set<string>()
  const queue = ['/']
  while (queue.length) {
    const path = queue.pop()!
    if (seen.has(path)) continue
    seen.add(path)
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('We don’t have that page')
    queue.push(...await page.evaluate(() => [...document.querySelectorAll('a')].map((a) => new URL(a.href)).filter((u) => u.origin === location.origin).map((u) => u.pathname)))
  }
  expect(seen.size).toBeGreaterThan(28)
})

test('the routine finder changes the products and adds all three', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Shiny' }).click()
  await expect(page.getByRole('link', { name: /Weightless Gel Cream/ }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Add all three, $116' }).click()
  await expect(drawer(page).getByRole('listitem')).toHaveCount(3)
  await expect(drawer(page)).toContainText('$116')
})

test('filters, search and sorting combine and live in the URL', async ({ page }) => {
  await page.goto('/shop')
  const count = page.getByRole('main').getByRole('status')
  await expect(count).toHaveText('18 products')
  await page.getByLabel('Step').selectOption('treat')
  await expect(count).toHaveText('4 products')
  await page.getByLabel('In stock only').check()
  await expect(count).toHaveText('3 products')
  await page.getByLabel('Sort').selectOption('high')
  const names = page.getByRole('main').getByRole('heading', { level: 3 })
  await expect(names).toHaveText(['Quiet Night Retinal Serum', 'First Light Vitamin C Serum', 'Deep Drink Hyaluronic Serum'])
  await page.reload()
  await expect(names.first()).toHaveText('Quiet Night Retinal Serum')
  await page.getByLabel('Skin').selectOption('Sensitive')
  await expect(count).toHaveText('1 product')
  await page.getByLabel('Search these products').pressSequentially('zzz deep')
  await expect(page.getByLabel('Search these products')).toHaveValue('zzz deep')
  await expect(page.getByText('No products match')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(count).toHaveText('18 products')
})

test('header search suggests products and opens full results', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  const box = page.getByRole('searchbox', { name: 'Search products' })
  await expect(box).toBeFocused()
  await box.fill('retinal')
  await expect(page.getByRole('banner').getByRole('link', { name: /Quiet Night/ })).toBeVisible()
  await box.fill('shea')
  await box.press('Enter')
  await expect(page).toHaveURL(/\/shop\?q=shea/)
  await expect(page.getByRole('main').getByRole('status')).toHaveText('3 products')
})

test('quantity, totals, free delivery, discount and badge stay in step', async ({ page }) => {
  await page.goto('/product/cloud-day-cream')
  await page.getByRole('main').getByRole('button', { name: 'One more' }).click()
  await page.getByRole('button', { name: 'Add to bag, $88' }).click()
  await expect(drawer(page)).toContainText('Standard delivery is free')
  await drawer(page).getByRole('button', { name: 'One less' }).click()
  await expect(drawer(page)).toContainText('$31 away from free delivery')
  await drawer(page).getByRole('link', { name: 'View bag' }).click()
  await expect(bagButton(page)).toHaveAccessibleName('Bag, 1 item')
  await expect(page.getByTestId('total')).toHaveText('$50')
  await page.getByRole('main').getByRole('button', { name: 'One more' }).click()
  await expect(page.getByTestId('total')).toHaveText('$88')
  await page.getByLabel('Discount code').fill('nope')
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByLabel('Discount code').fill('velora10')
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect(page.getByTestId('total')).toHaveText('$79.20')
  await page.reload()
  await expect(page.getByTestId('total')).toHaveText('$79.20')
  await expect(bagButton(page)).toHaveAccessibleName('Bag, 2 items')
  await page.getByRole('button', { name: 'Remove Cloud Day Cream' }).click()
  await expect(page.getByRole('main').getByText('Your bag is empty.')).toBeVisible()
  await expect(bagButton(page)).toHaveAccessibleName('Bag, 0 items')
})

test('stock limits hold everywhere', async ({ page }) => {
  await page.goto('/product/quiet-night-retinal-serum')
  const more = page.getByRole('main').getByRole('button', { name: 'One more' })
  for (let i = 0; i < 3; i++) await more.click()
  await expect(more).toBeDisabled()
  await page.getByRole('button', { name: /^Add to bag, / }).click()
  await expect(drawer(page)).toContainText('That is all we have in stock.')
  await page.getByRole('button', { name: 'Close bag' }).click()
  await expect(page.getByRole('button', { name: 'All in your bag' })).toBeDisabled()
  await page.goto('/product/even-out-exfoliant')
  await expect(page.getByRole('main').getByRole('button', { name: 'Sold out' }).first()).toBeDisabled()
})

test('the wishlist is shared by cards, header and page, and feeds the bag', async ({ page }) => {
  await page.goto('/shop')
  await page.getByRole('button', { name: 'Save Slow Body Oil' }).click()
  await page.goto('/product/slow-body-oil')
  await page.getByRole('button', { name: 'Saved to wishlist' }).waitFor()
  await page.getByRole('banner').getByRole('link', { name: 'Wishlist, 1 saved' }).click()
  await page.getByRole('button', { name: 'Add Slow Body Oil to bag' }).click()
  await expect(drawer(page)).toContainText('$42')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Save Slow Body Oil' }).click()
  await expect(page.getByText('Nothing saved yet.')).toBeVisible()
})

test('checkout validates, then the order empties the bag', async ({ page }) => {
  await addFromPage(page, 'daily-veil-spf-50')
  await drawer(page).getByRole('link', { name: 'Check out' }).click()
  await expect(page.getByText('nothing is charged')).toBeVisible()
  await expect(page.getByLabel(/card number/i)).toHaveCount(0)
  await page.getByRole('button', { name: 'Place demo order' }).click()
  await expect(page.getByLabel('Email')).toBeFocused()
  await expect(page.getByText('Enter your full name.')).toBeVisible()
  await fillAddress(page)
  await expect(page.getByText('Enter your full name.')).toBeHidden()
  await page.getByLabel('Country').selectOption('United Kingdom')
  await page.getByRole('button', { name: 'Place demo order' }).click()
  await expect(page.getByLabel('Postcode')).toBeFocused()
  await page.getByLabel('Country').selectOption('Egypt')
  await expect(page.getByTestId('total')).toHaveText('$40')
  await page.getByLabel(/Express/).check()
  await expect(page.getByTestId('total')).toHaveText('$48')
  await page.getByRole('button', { name: 'Place demo order' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thank you, Layla')
  await expect(page.getByTestId('total')).toHaveText('$48')
  await expect(page.getByRole('main')).toContainText('14 Brazil Street')
  await expect(bagButton(page)).toHaveAccessibleName('Bag, 0 items')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thank you, Layla')
  await page.goto('/checkout')
  await expect(page.getByText('There is nothing to check out yet.')).toBeVisible()
})

test('a second tab follows, and damaged storage does not break the shop', async ({ page, context }) => {
  await page.goto('/')
  const other = await context.newPage()
  await addFromPage(other, 'sun-stick-spf-50')
  await expect(bagButton(page)).toHaveAccessibleName('Bag, 1 item')
  await other.close()
  await page.evaluate(() => localStorage.setItem('velora:shop', JSON.stringify({ version: 1, state: { cart: { gone: 3, 'cloud-day-cream': 999, 'slow-body-oil': 'x' }, wishlist: ['gone'], promo: 'FREE', orders: null } })))
  await page.goto('/cart')
  await expect(bagButton(page)).toHaveAccessibleName('Bag, 22 items')
})

test('the menu and bag work from the keyboard', async ({ page, isMobile }) => {
  await page.goto('/')
  if (isMobile) {
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('navigation', { name: 'Shop' }).getByRole('link', { name: 'Protect' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Protect')
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
  }
  await bagButton(page).focus()
  await page.keyboard.press('Enter')
  await expect(drawer(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawer(page)).toBeHidden()
  await expect(bagButton(page)).toBeFocused()
})
