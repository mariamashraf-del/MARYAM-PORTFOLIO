import { arabic, arabicShort, latin, mark } from './lettering.mjs'
import { icons } from './icons.mjs'
import { projects } from './projects.mjs'
import { featured, site } from './site.mjs'
import { text } from './text.mjs'

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const by = (id) => projects.find((p) => p.id === id)

// Addresses are relative, so the site works in any folder, on any host.
function tools({ lang, path }) {
  const i = lang === 'ar' ? 1 : 0
  const up = '../'.repeat(path.split('/').length - 1)
  const t = (pair) => esc(pair[i])
  return {
    i, t, up,
    home: (hash = '') => `${up}${lang === 'ar' ? 'ar/' : ''}index.html${hash}`,
    to: (p) => `${up}${lang === 'ar' ? 'ar/' : ''}work/${p.id}.html`,
    name: (p) => esc(i && p.ar ? p.ar : p.name),
  }
}

function frame(context, { title, description, image, body, klass }) {
  const { lang, path, final, url } = context
  const { i, t, up, home } = tools(context)
  const plain = path.replace(/^ar\//, '')
  const clean = (p) => `${url}/${p.replace(/index\.html$/, '')}`
  const other = up + (i ? plain : `ar/${plain}`)
  return `<!doctype html>
<html lang="${lang}" dir="${i ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
${final ? '' : '<meta name="robots" content="noindex">\n'}<meta name="theme-color" content="#c5d1b4">
${url ? `<link rel="canonical" href="${clean(path)}">
<link rel="alternate" hreflang="en" href="${clean(plain)}"><link rel="alternate" hreflang="ar" href="${clean(`ar/${plain}`)}"><link rel="alternate" hreflang="x-default" href="${clean(plain)}">
<meta property="og:url" content="${clean(path)}"><meta property="og:image" content="${url}/images/${image}">\n` : ''}<meta property="og:type" content="website"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml">
<link rel="preload" href="${up}fonts/kufam-${i ? 'arabic' : 'latin'}-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}style.css">
</head>
<body class="${klass}">
<a class="skip" href="#main">${t(text.skip)}</a>
<header class="top">
<a class="brand" href="${home()}" aria-label="MARYAM">${mark}</a>
<nav>${Object.entries(text.nav).map(([id, label]) => `<a href="${id === 'contact' ? '#contact' : home(`#${id}`)}">${t(label)}</a>`).join('')}</nav>
<a class="lang" href="${other}" lang="${i ? 'en' : 'ar'}" hreflang="${i ? 'en' : 'ar'}">${t(text.other)}</a>
</header>
<main id="main">
${body}
</main>
${contact(context)}
</body>
</html>
`
}

function contact(context) {
  const { t, i, home } = tools(context)
  const { email, linkedin, github, whatsapp } = site.contact
  const show = (link) => esc(link.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, ''))
  const away = 'target="_blank" rel="noopener"'
  const ways = [
    ['email', email, `href="mailto:${esc(email)}"`, t(text.email), `<bdi>${esc(email)}</bdi>`],
    ['whatsapp', whatsapp, `href="https://wa.me/${esc(whatsapp)}" ${away}`, t(text.whatsapp), t(text.chat)],
    ['linkedin', linkedin, `href="${esc(linkedin)}" ${away}`, 'LinkedIn', `<bdi>${show(linkedin)}</bdi>`],
    ['github', github, `href="${esc(github)}" ${away}`, 'GitHub', `<bdi>${show(github)}</bdi>`],
  ].filter(([, value]) => value)
  return `<section id="contact" class="contact">
<h2>${t(text.contact)}</h2>
<p>${t(text.contact_text)}</p>
<ul class="ways">${ways.map(([id, , link, label, line]) => `<li><a ${link}>${icons[id]}<span><b>${label}</b><span>${line}</span></span></a></li>`).join('')}</ul>
</section>
<footer>
<a class="sign" href="${home()}" aria-label="${i ? 'مريم' : 'MARYAM'}">${i ? arabicShort : latin}</a>
<p>${t(text.about)}<br>${t(text.both)}</p>
<ul>${ways.map(([id, , link, label]) => `<li><a ${link}>${icons[id]}${label}</a></li>`).join('')}</ul>
</footer>`
}

function card(context, p, { first } = {}) {
  const { t, up, to, name } = tools(context)
  return `<article class="card" style="--c:${p.color}">
<a href="${to(p)}">
<figure><img src="${up}images/${p.id}-1.webp" width="1600" height="1000" alt="" ${first ? 'fetchpriority="high"' : 'loading="lazy"'} style="view-transition-name:${p.id}"></figure>
<h3>${name(p)}</h3>
<p>${t(p.line)}</p>
<small>${t(p.what)}. ${t(text.concept)}</small>
</a></article>`
}

export function home(context) {
  const { i, t, up, to, name } = tools(context)
  const rest = (kind) => projects.filter((p) => p.kind === kind && !featured[kind].includes(p.id))
  const side = (kind) => `<section class="side" aria-labelledby="${kind}">
<h2 id="${kind}">${t(text[kind])}</h2><p class="lead">${t(text[`${kind}_line`])}</p>
${featured[kind].map((id, n) => card(context, by(id), { first: n === 0 })).join('')}
<h3 class="small">${t(text.more)}</h3>
<ul class="rest">${rest(kind).map((p) => `<li><a href="${to(p)}"><img src="${up}images/${p.id}-1.webp" width="1600" height="1000" alt="" loading="lazy" style="view-transition-name:${p.id}"><span><b>${name(p)}</b>${t(p.line)}</span></a></li>`).join('')}</ul>
${kind === 'auto' ? `<div class="honest"><h3>${t(text.honest)}</h3><p>${t(text.honest_text)}</p></div>` : ''}
</section>`
  const stories = ['takeed', 'nexora', 'mizan', 'clinova'].map(by)
  const list = (kind) => `<section><h3>${t(text[kind])}</h3><ul>${text[`${kind}_list`].map((s) => `<li><b>${esc(s[i])}</b><span>${esc(s[i + 2])}</span></li>`).join('')}</ul></section>`
  const nameStory = `<div class="story">${mark}<div><h3>${t(text.mark)}</h3><p>${t(text.mark_text)}</p><p>${t(text.color_text)}</p></div></div>`
  const body = `<div class="name">
<h1><span class="hidden">${t(text.about)}. </span>${i ? arabic : latin}</h1>
<div class="legs" id="work">
<p class="hello">${t(text.hello)}</p>
<p class="jump"><a href="#web">${t(text.web)}</a><a href="#auto">${t(text.auto)}</a></p>
<div class="two">${side('web')}${side('auto')}</div>
</div></div>
<section class="think band">
<h2>${t(text.think)}</h2><p class="lead">${t(text.think_text)}</p>
<div class="stories">${stories.map((p) => `<article><h3>${esc(p.decision[i])}</h3><p>${esc(p.decision[i + 2])}</p><a href="${to(p)}">${t(text.read)} ${name(p)}</a></article>`).join('')}</div>
</section>
<section class="services band" id="services">
<h2>${t(text.services)}</h2><p class="lead">${t(text.services_text)}</p>
<div class="two">${list('web')}${list('auto')}</div>
<h2 class="process">${t(text.process)}</h2>
<ol>${text.steps.map((s) => `<li><h3>${esc(s[i])}</h3><p>${esc(s[i + 2])}</p></li>`).join('')}</ol>
</section>
<section class="about band ${site.portrait ? 'pictured' : ''}" id="about">
${site.portrait ? `<div class="arch"><img src="${up}images/${esc(site.portrait)}" alt="${t(text.about)}" loading="lazy"></div>` : nameStory}
<div class="bio"><h2>${t(text.about)}</h2>${text.bio.map((p) => `<p>${t(p)}</p>`).join('')}</div>
${site.portrait ? nameStory : ''}
<div class="two who"><section><h3>${t(text.client)}</h3><p>${t(text.client_text)}</p></section><section><h3>${t(text.team)}</h3><p>${t(text.team_text)}</p></section></div>
</section>`
  return frame(context, { title: t(text.title), description: t(text.about_page), image: 'haven-1.webp', body, klass: 'home' })
}

export function project(context, p) {
  const { i, t, up, home: start, to, name } = tools(context)
  // The next one is always from the other field.
  const own = projects.filter((x) => x.kind === p.kind), others = projects.filter((x) => x.kind !== p.kind)
  const at = own.indexOf(p)
  const next = p.kind === 'web' ? others[at % others.length] : own.length > at + 1 ? others[at + 1] : others[0]
  const folder = p.kind === 'web' ? p.folder : `automation/${p.folder}`
  const code = site.repository ? `<a class="button" href="${esc(site.repository)}/tree/main/${folder}">${t(text.code)}</a>` : ''
  const action = p.kind === 'web'
    ? `<a class="button main" href="${up}live/${p.id}/index.html">${t(text.open)}</a>${code}<small>${i ? t(text.live_note) : ''}</small>`
    : `<a class="button main" href="#video">${t(text.watch)}</a>${code}`
  const part = (title, html) => `<section><h2>${title}</h2><div>${html}</div></section>`
  const alt = `${name(p)}, ${t(p.what)}`
  const body = `<div class="case" style="--c:${p.color}">
<div class="intro"><h1>${name(p)}</h1><p class="hello">${t(p.line)}</p>
<p>${t(text.concept)}. ${t(p.who)}.</p><p class="actions">${action}</p></div>
<figure class="big"><img src="${up}images/${p.id}-1.webp" width="1600" height="1000" alt="${alt}" style="view-transition-name:${p.id}"></figure>
<div class="parts">
${part(t(text.problem), `<p>${t(p.problem)}</p>`)}
${part(t(text.built), `<ul>${p.built.map((b) => `<li>${t(b)}</li>`).join('')}</ul>`)}
</div>
${p.kind === 'web'
    ? `<div class="shots"><img src="${up}images/${p.id}-2.webp" width="1600" height="1000" alt="${alt}" loading="lazy"><img src="${up}images/${p.id}-m.webp" width="600" height="1230" alt="${alt}, ${t(text.phone)}" loading="lazy"></div>`
    : `<div class="shots one" id="video"><video width="1920" height="${p.size ?? 980}" controls preload="none" playsinline poster="${up}images/${p.id}-2.webp" aria-label="${t(text.watch)}: ${name(p)}"><source src="${up}video/${p.id}.mp4" type="video/mp4"></video><small>${t(text.watch_note)}</small></div>`}
<section class="decision"><p>${t(text.decision)}</p><div><h2>${esc(p.decision[i])}</h2><p>${esc(p.decision[i + 2])}</p></div></section>
<div class="parts">
${part(t(text.checked), `<p>${t(p.checked ?? text.web_checked)}</p>`)}
${part(t(text.limit), `<p>${t(p.limit)}</p>`)}
${part(t(text.tools), `<p>${i ? `<bdi dir="ltr">${esc(p.tools)}</bdi>` : esc(p.tools)}</p>`)}
</div>
<nav class="next"><a href="${to(next)}" style="--c:${next.color}"><small>${t(text.next)}</small><b>${name(next)}</b><span>${t(next.line)}</span><img src="${up}images/${next.id}-1.webp" width="1600" height="1000" alt="" loading="lazy"></a><a class="all" href="${start('#work')}">${t(text.all)}</a></nav>
</div>`
  return frame(context, { title: `${name(p)}, ${t(p.what)}`, description: `${t(p.line)}. ${t(text.concept)}.`, image: `${p.id}-1.webp`, body, klass: 'project' })
}

// Shown for any wrong address, so it can't rely on relative paths.
export function lost({ url }) {
  const root = url ? `${new URL(url).pathname.replace(/\/$/, '')}/` : '/'
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${text.lost[0]}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:16px;padding:24px;text-align:center;background:#c5d1b4;color:#351431;font:18px/1.5 system-ui}svg{width:160px;fill:none;stroke:currentColor;stroke-width:20}a{color:inherit}h1{font-size:28px;margin:0}</style>
${mark}<h1>${text.lost[0]}</h1><p lang="ar" dir="rtl">${text.lost[1]}</p><p><a href="${root}">${text.back[0]}</a> &nbsp; <a href="${root}ar/" lang="ar">${text.back[1]}</a></p></html>`
}
