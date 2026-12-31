import { expect, test as base, type Page } from '@playwright/test'
import { doctors, getDoctor } from '../src/data/doctors'
import { demoBookings, reference } from '../src/lib/demo'
import { daySlots, freeTimes, nextFree, slotKey } from '../src/lib/schedule'
import { addDays, toMinutes } from '../src/lib/time'

/** Monday 4 January 2027, 09:00 in Dubai. */
const CLOCK = '2027-01-04T05:00:00Z'
const now = { day: '2027-01-04', time: '09:00' }
const demo = demoBookings(now)
const taken = new Set(demo.filter((b) => b.status !== 'cancelled').map(slotKey))

/** Any console error or warning, page error or failed request fails the test. */
const test = base.extend<{ clean: void }>({
  clean: [async ({ page, context }, use) => {
    const problems: string[] = []
    await context.clock.setFixedTime(CLOCK)
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()) })
    page.on('pageerror', (e) => problems.push(String(e)))
    page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`) })
    await use()
    expect(problems).toEqual([])
  }, { auto: true }],
})

const slot = (slug: string, n = 0) => nextFree(getDoctor(slug)!, taken, now, n + 1)[n]
const formUrl = (x: { doctor: string; day: string; time: string }) => `/book/${x.doctor}/details?day=${x.day}&time=${x.time}`

async function fill(page: Page, birth = '1990-05-12') {
  await page.getByLabel(/full name/i).fill('Lina Test')
  await page.getByLabel('Date of birth').fill(birth)
  await page.getByLabel(/phone/i).fill('+971 50 000 9999')
  await page.getByLabel(/email/i).fill('lina@example.com')
  await page.getByRole('radio', { name: 'Yes' }).check()
  await page.getByLabel('Reason for the visit').fill('Sore knee')
  await page.getByRole('checkbox').check()
}
async function book(page: Page, x: { doctor: string; day: string; time: string }) {
  await page.goto(formUrl(x))
  await fill(page)
  await page.getByRole('button', { name: `Book ${x.time}` }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('You’re booked')
}

test('demo data is consistent', () => {
  const active = demo.filter((b) => b.status !== 'cancelled')
  expect(new Set(active.map(slotKey)).size).toBe(active.length)
  expect(new Set(demo.map((b) => reference(b.id))).size).toBe(demo.length)
  for (const b of demo) {
    expect(daySlots(getDoctor(b.doctor)!, b.day)).toContain(b.time)
    const past = b.day < now.day || (b.day === now.day && toMinutes(b.time) + getDoctor(b.doctor)!.length <= toMinutes(now.time))
    expect(past ? ['completed', 'missed', 'cancelled'] : ['pending', 'confirmed', 'cancelled']).toContain(b.status)
  }
  // Tomorrow, the same people still hold the same times.
  const later = new Set(demoBookings({ day: addDays(now.day, 1), time: '09:00' }).map((b) => b.id))
  expect(demo.filter((b) => b.day > now.day && !later.has(b.id))).toEqual([])
})

test('every page opens, fits the screen and loads its images', async ({ page }) => {
  for (const path of ['/', '/doctors', '/doctors/helen-marsh', '/book/omar-rahman', formUrl(slot('sara-qureshi')), '/appointments', '/appointments/none', '/visit', '/admin', '/doctors/nobody', '/book/nobody', '/nothing']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0)
    expect(await page.evaluate(async () => {
      const images = [...document.images]
      images.forEach((i) => { i.loading = 'eager' })
      await Promise.all(images.map((i) => i.decode().catch(() => {})))
      return images.filter((i) => !i.naturalWidth).map((i) => i.src)
    }), path).toEqual([])
  }
})

test('the home page offers the next free time and the board follows the day', async ({ page }) => {
  await page.goto('/')
  const first = doctors.filter((d) => d.specialty === 'general').flatMap((d) => nextFree(d, taken, now)).sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time))[0]
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`today at ${first.time}`)
  const day = addDays(now.day, 3)
  await page.getByRole('button', { name: /^Thursday 7 January/ }).click()
  const time = freeTimes(getDoctor('helen-marsh')!, day, taken, now)[0]
  await page.getByLabel('Show').selectOption('general')
  await expect(page.getByRole('link', { name: /^Book Dr Omar Rahman/ })).toHaveCount(0)
  await page.getByRole('link', { name: `Book Dr Helen Marsh at ${time}` }).filter({ visible: true }).click()
  await expect(page.getByRole('button', { name: `Book ${time}` })).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('button', { name: /^Sunday 10 January/ })).toBeDisabled()
})

test('doctor search, specialty, language and availability combine', async ({ page }) => {
  await page.goto('/doctors')
  const count = page.getByRole('main').getByRole('status')
  await expect(count).toContainText('10 doctors')
  await page.getByLabel('Name or problem').pressSequentially('back pain')
  await expect(count).toContainText('1 doctor,')
  await expect(page.getByRole('heading', { name: 'Dr Daniel Tan' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await page.getByLabel('Language').selectOption('Arabic')
  await expect(count).toContainText('2 doctors')
  await page.getByLabel('Specialty').selectOption('heart')
  await page.reload()
  await expect(count).toContainText('1 doctor,')
  await page.getByLabel('Specialty').selectOption('digestion')
  await page.getByLabel('Free', { exact: true }).selectOption('today')
  await expect(page.getByText('No doctor matches all of that.')).toBeVisible()
})

test('a patient picks a time, is validated, books, and the time disappears', async ({ page }) => {
  await page.goto('/doctors/daniel-tan')
  await page.getByRole('link', { name: 'See all times' }).click()
  await expect(page.getByRole('button', { name: 'Choose a time first' })).toBeDisabled()
  const x = slot('daniel-tan')
  await page.getByRole('button', { name: x.time, exact: true }).click()
  await page.getByRole('link', { name: 'Continue' }).click()
  await page.getByRole('button', { name: `Book ${x.time}` }).click()
  await expect(page.getByLabel('Full name')).toBeFocused()
  await expect(page.getByText('Tell us if this is a first visit.')).toBeVisible()
  await fill(page)
  await page.getByLabel('Phone').fill('12')
  await page.getByRole('button', { name: `Book ${x.time}` }).click()
  await expect(page.getByLabel('Phone')).toBeFocused()
  await page.getByLabel('Phone').fill('+971 50 000 9999')
  await page.getByRole('button', { name: `Book ${x.time}` }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`You’re booked today at ${x.time}`)
  await page.reload()
  await expect(page.getByText('Lina Test')).toBeVisible()
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Add to calendar' }).click()
  expect((await file).suggestedFilename()).toBe(`clinova-${x.day}.ics`)
  await page.goto(`/book/daniel-tan?day=${x.day}`)
  await expect(page.getByRole('button', { name: `${x.time}, not available` })).toBeDisabled()
})

test('two tabs cannot book the same time', async ({ page, context }) => {
  const x = slot('elena-vargas')
  const other = await context.newPage()
  await page.goto(formUrl(x))
  await fill(page)
  await book(other, x)
  await expect(page.getByRole('alert')).toContainText(`${x.time} is no longer free.`)
  await expect(page.getByLabel('Full name')).toHaveValue('Lina Test')
  await page.getByRole('button', { name: 'Book', exact: true }).click()
  await expect(page).toHaveURL(/details/)
  const next = slot('elena-vargas', 1)
  await page.getByRole('alert').getByRole('link').first().click()
  await page.getByRole('button', { name: `Book ${next.time}` }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(next.time)
})

test('a write that arrives late is refused even if the page has not noticed', async ({ page }) => {
  const x = slot('omar-rahman')
  await page.goto(formUrl(x))
  await fill(page)
  // Same-tab storage writes fire no event, so the open page still believes the time is free.
  await page.evaluate((s) => localStorage.setItem('clinova:bookings', JSON.stringify({ online: [{ id: 'rival', source: 'online', ...s, status: 'pending', patient: { name: 'Rival Person', birth: '1980-01-01', phone: '12345678', email: 'r@example.com', firstVisit: true, reason: 'x' } }], changes: {} })), x)
  await page.getByRole('button', { name: `Book ${x.time}` }).click()
  await expect(page).toHaveURL(/details/)
  const online = await page.evaluate(() => JSON.parse(localStorage.getItem('clinova:bookings')!).online.length)
  expect(online).toBe(1)
})

test('taken, past and unknown times in the address are refused', async ({ page }) => {
  const held = demo.find((b) => b.day === '2027-01-05' && b.status === 'confirmed')!
  for (const x of [held, { doctor: 'helen-marsh', day: '2027-01-04', time: '08:00' }, { doctor: 'helen-marsh', day: '2027-01-05', time: '08:07' }, { doctor: 'helen-marsh', day: '2027-09-01', time: '08:00' }]) {
    await page.goto(formUrl(x))
    await expect(page.getByRole('alert')).toContainText('is no longer free.')
  }
})

test('age rules send children and adults to the right doctor', async ({ page }) => {
  const x = slot('thandi-moyo')
  await page.goto(formUrl(x))
  await fill(page, '1990-05-12')
  await page.getByRole('button', { name: `Book ${x.time}` }).click()
  await expect(page.getByText('Dr Thandi Moyo sees patients under 16.')).toBeVisible()
  await page.getByLabel('Date of birth').fill('2020-05-12')
  await page.getByRole('button', { name: `Book ${x.time}` }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('You’re booked')
})

test('a patient cancels and the time is free again', async ({ page }) => {
  const x = slot('priya-nair')
  await book(page, x)
  await page.goto('/appointments')
  await page.getByRole('main').getByRole('link', { name: /Dr Priya Nair/ }).click()
  await page.getByRole('button', { name: 'Cancel appointment' }).click()
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This appointment is cancelled')
  await page.goto(`/book/priya-nair?day=${x.day}`)
  await expect(page.getByRole('button', { name: x.time, exact: true })).toBeEnabled()
})

test('the desk sees a website booking, confirms it, moves it and cancels it', async ({ page }) => {
  const x = slot('sara-qureshi')
  await book(page, x)
  const url = page.url()
  await page.goto('/admin')
  await page.getByLabel('When').selectOption('coming')
  await page.getByLabel('Search').fill('lina test')
  await expect(page.getByText('1 booking', { exact: true })).toBeVisible()
  await page.getByLabel(/^Status of Lina Test/).selectOption('confirmed')
  await page.getByRole('button', { name: /^Open Lina Test/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Move appointment' }).click()
  const to = slot('sara-qureshi', 1)
  await dialog.getByRole('button', { name: to.time, exact: true }).click()
  await dialog.getByRole('button', { name: `Move to ${to.time}` }).click()
  await expect(dialog.getByRole('status')).toContainText('Moved to')
  await page.goto(url)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(to.time)
  await expect(page.getByText('The clinic has confirmed this time.')).toBeVisible()
  await page.goto(`/book/sara-qureshi?day=${x.day}`)
  await expect(page.getByRole('button', { name: x.time, exact: true })).toBeEnabled()
  await page.goto('/admin')
  await page.getByLabel('When').selectOption('coming')
  await page.getByLabel('Search').fill('lina test')
  await page.getByRole('button', { name: /^Open Lina Test/ }).click()
  await dialog.getByRole('button', { name: 'Cancel appointment' }).click()
  await dialog.getByRole('button', { name: 'Yes, cancel it' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByLabel(/^Status of Lina Test/)).toHaveValue('cancelled')
})

test('a cancelled demo booking frees its time, and cannot come back once it is rebooked', async ({ page }) => {
  const b = demo.find((x) => x.day === now.day && x.time > '10:00' && x.status === 'confirmed' && x.doctor === 'helen-marsh')!
  const row = () => page.getByLabel(`Status of ${b.patient.name}, ${b.time}`)
  await page.goto('/admin')
  await page.getByLabel('Doctor', { exact: true }).selectOption('helen-marsh')
  await page.getByLabel('Search').fill(b.patient.name)
  // Appointments that haven't started can't be completed or missed.
  await expect(row().locator('option')).toHaveText(['To confirm', 'Confirmed', 'Cancelled'])
  await row().selectOption('cancelled')
  await book(page, b)
  await page.goto('/admin')
  await page.getByLabel('Search').fill(b.patient.name)
  await row().selectOption('confirmed')
  await expect(page.getByRole('alert')).toContainText('someone else has booked it')
  await expect(row()).toHaveValue('cancelled')
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Reset demo data' }).click()
  await expect(row()).toHaveValue('confirmed')
})

test('desk filters, pages, days and board agree with the data', async ({ page }) => {
  await page.goto('/admin')
  const today = demo.filter((b) => b.day === now.day)
  await expect(page.getByText(`${today.length} bookings`, { exact: true })).toBeVisible()
  await page.getByLabel('Status', { exact: true }).selectOption('pending')
  await expect(page.getByText(new RegExp(`^${today.filter((b) => b.status === 'pending').length} bookings?$`))).toBeVisible()
  await page.getByLabel('Status', { exact: true }).selectOption('')
  await page.getByLabel('When').selectOption('all')
  await expect(page.getByText(`Page 1 of ${Math.ceil(demo.length / 12)}`)).toBeVisible()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page.getByText('Page 2 of')).toBeVisible()
  await page.getByRole('button', { name: 'Previous day' }).click()
  await expect(page.getByText('The clinic is closed on Sundays.')).toBeVisible()
  await page.getByRole('button', { name: 'Today' }).click()
  const b = today.find((x) => x.status === 'confirmed')!
  await page.getByRole('button', { name: `${b.time}, ${b.patient.name}, Confirmed` }).click()
  await expect(page.getByRole('dialog', { name: b.patient.name })).toContainText(reference(b.id))
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('demo patients are not reachable from the patient pages, and damaged storage is survived', async ({ page }) => {
  await page.goto(`/appointments/${demo.at(-1)!.id}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('We can’t find that appointment')
  await page.evaluate(() => localStorage.setItem('clinova:bookings', '{"online":[null,{"id":"x"}],"changes":{"a":{"status":"nope"}}}'))
  await page.goto('/appointments')
  await expect(page.getByText('Nothing booked in this browser')).toBeVisible()
  await page.evaluate(() => localStorage.setItem('clinova:bookings', 'not json'))
  await page.goto('/admin')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Monday 4 January')
})
