// Checks the built site: every link and picture exists, both languages are complete, and nothing personal is missing or made up.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { projects } from '../src/projects.mjs'
import { featured, site } from '../src/site.mjs'
import { text } from '../src/text.mjs'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
const pages = ['index.html', 'ar/index.html', ...['work', 'ar/work'].flatMap((d) => readdirSync(join(root, d)).map((f) => `${d}/${f}`))]
const read = (p) => readFileSync(join(root, p), 'utf8')
const pairs = (value, path = '') => Array.isArray(value)
  ? typeof value[0] === 'string' ? [[path, value]] : value.flatMap((v, n) => pairs(v, `${path}.${n}`))
  : value && typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => pairs(v, `${path}.${k}`)) : []

test('eleven projects, two of each field first', () => {
  assert.equal(projects.length, 11)
  assert.equal(featured.web.length, 2)
  assert.equal(featured.auto.length, 2)
  for (const kind of ['web', 'auto']) for (const id of featured[kind]) assert.equal(projects.find((p) => p.id === id).kind, kind)
  assert.equal(text.web_list.length, text.auto_list.length)
  for (const lang of ['', 'ar/']) for (const p of projects) assert.ok(read(`${lang}index.html`).includes(`work/${p.id}.html`), p.id)
})

test('every text exists in English and Arabic', () => {
  for (const [path, value] of [...pairs(text, 'text'), ...pairs(projects, 'projects')]) {
    assert.equal(value.length % 2, 0, path)
    if (path === 'text.other') continue
    value.forEach((v, n) => {
      assert.ok(v.trim(), path)
      if (n % 2) assert.match(v, /[\u0600-\u06ff]/, path)
    })
  }
})

test('every link, picture and anchor leads somewhere', () => {
  for (const page of pages) {
    const html = read(page)
    for (const [, address] of html.matchAll(/(?:href|src|poster)="([^"]+)"/g)) {
      if (/^(https:|mailto:)/.test(address)) continue
      const [path, hash] = address.split('#')
      const file = path ? resolve(root, dirname(page), path) : join(root, page)
      assert.ok(existsSync(file), `${page}: ${address}`)
      if (hash) assert.ok(readFileSync(file, 'utf8').includes(`id="${hash}"`), `${page}: ${address}`)
    }
    const names = [...html.matchAll(/view-transition-name:([a-z]+)/g)].map((m) => m[1])
    assert.equal(new Set(names).size, names.length, page)
  }
})

test('every project page says that it is a concept project', () => {
  for (const page of pages.filter((p) => p.includes('work/'))) assert.ok(read(page).includes(text.concept[page.startsWith('ar/') ? 1 : 0]), page)
})

test('no page needs JavaScript or another server', () => {
  for (const page of pages) assert.doesNotMatch(read(page), /<script|@import|src="https?:/, page)
  assert.doesNotMatch(read('style.css'), /https?:/)
})

test('every way to get in touch is on every page, twice, and correct', () => {
  const { email, whatsapp, linkedin, github } = site.contact
  for (const page of pages) {
    const html = read(page)
    for (const link of [`mailto:${email}`, `https://wa.me/${whatsapp}`, linkedin, github]) assert.equal(html.split(`href="${link}"`).length - 1, 2, `${page}: ${link}`)
    const shown = html.replace(/<[^>]+>/g, ' ')
    assert.ok(!shown.replace(/[\s+()-]/g, '').includes(whatsapp), `${page} shows the phone number`)
    assert.doesNotMatch(html, /utm_|example\.com|To be added|href="(mailto:|https:\/\/wa\.me\/)?"/, page)
  }
})

test('without a portrait, no empty picture is shown', { skip: Boolean(site.portrait) }, () => {
  for (const page of pages) assert.doesNotMatch(read(page), /class="arch"|images\/"/, page)
})
