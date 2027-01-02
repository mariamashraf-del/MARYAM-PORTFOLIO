// Writes the whole site to dist/: one folder of plain HTML, CSS and pictures, without any JavaScript.
//   node build.mjs            preview: empty contact places are shown, search engines are kept out
//   node build.mjs --final    for publishing: stops if there is no way to contact you
// SITE_URL=https://... adds the addresses that search engines and link previews need.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { featured, site } from './src/site.mjs'
import { projects } from './src/projects.mjs'
import { home, lost, project } from './src/pages.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, 'dist')
const final = process.argv.includes('--final')
const url = (process.env.SITE_URL ?? '').replace(/\/$/, '')

const { email, linkedin, github, whatsapp } = site.contact
const problems = []
if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push('contact.email is not an email address')
if (whatsapp && !/^[1-9]\d{7,14}$/.test(whatsapp)) problems.push('contact.whatsapp must be digits only, with the country code')
for (const [name, value] of Object.entries({ linkedin, github, repository: site.repository })) if (value && !/^https:\/\/[^\s"<>]+$/.test(value)) problems.push(`${name} must start with https://`)
if (site.portrait && !existsSync(join(here, 'public/images', site.portrait))) problems.push(`public/images/${site.portrait} doesn't exist`)
if (final && !email && !linkedin && !whatsapp) problems.push('there is no way to contact you yet: fill in src/site.mjs')
for (const id of [...featured.web, ...featured.auto]) if (!projects.some((p) => p.id === id)) problems.push(`there is no project called ${id}`)
if (problems.length) {
  console.error(problems.map((p) => `- ${p}`).join('\n'))
  process.exit(1)
}

rmSync(out, { recursive: true, force: true })
mkdirSync(join(out, 'work'), { recursive: true })
mkdirSync(join(out, 'ar/work'), { recursive: true })
cpSync(join(here, 'public'), out, { recursive: true })
cpSync(join(here, 'src/style.css'), join(out, 'style.css'))

// The live demos and videos come from the project folders beside this one, so they are never stored twice.
const missing = []
for (const p of projects) {
  const from = join(here, '..', p.kind === 'web' ? `${p.folder}/dist-hash` : `automation/${p.folder}/docs/demo.mp4`)
  const to = join(out, p.kind === 'web' ? `live/${p.id}` : `video/${p.id}.mp4`)
  if (existsSync(from)) cpSync(from, to, { recursive: true })
  else missing.push(from)
}
if (missing.length) {
  console.error(`Not found:\n${missing.join('\n')}\nRun "npm ci" and "npm run build:preview" in the website folders first.`)
  process.exit(1)
}

const pages = []
for (const lang of ['en', 'ar']) {
  const at = lang === 'en' ? '' : 'ar/'
  const context = { lang, final, url }
  pages.push([`${at}index.html`, home({ ...context, path: `${at}index.html` })])
  for (const p of projects) pages.push([`${at}work/${p.id}.html`, project({ ...context, path: `${at}work/${p.id}.html` }, p)])
}
for (const [path, html] of pages) writeFileSync(join(out, path), html)
writeFileSync(join(out, '404.html'), lost({ final, url }))
writeFileSync(join(out, '.nojekyll'), '')
if (url) {
  const list = pages.map(([path]) => `<url><loc>${url}/${path.replace(/index\.html$/, '')}</loc></url>`).join('')
  writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${list}</urlset>`)
}
console.log(`${pages.length + 1} pages written to dist/${final ? '' : ' (preview)'}`)
