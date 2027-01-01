// Invoices as different suppliers would design them. Used for the samples and for the measurements.
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
export const cents = (s) => Math.round(Number(s) * 100)
export const money = (c, style = 'en') => {
  const [whole, part] = (c / 100).toFixed(2).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, { en: ',', de: '.', ar: '٬', plain: '' }[style])
  const out = grouped + { en: '.', de: ',', ar: '٫', plain: '.' }[style] + part
  return style === 'ar' ? out.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]) : out
}
const arabicDigits = (s) => String(s).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d])
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const dates = { iso: (d) => d, slash: (d) => d.split('-').reverse().join('/'), long: (d) => { const [y, m, n] = d.split('-'); return `${Number(n)} ${MONTHS[m - 1]} ${y}` } }
const spaced = (iban) => iban.replace(/(.{4})/g, '$1 ').trim()

export function sums(inv) {
  const lines = inv.lines.map(([sku, quantity, price]) => ({ sku, quantity, price: cents(price), amount: Math.round(quantity * cents(price)) }))
  const net = lines.reduce((a, l) => a + l.amount, 0)
  const vat = Math.round(net * 0.14)
  return { lines, net, vat, total: net + vat + cents(inv.total_plus ?? 0) }
}

const base = (dir, font, body, css = '') => `<!doctype html><html dir="${dir}"><meta charset="utf-8"><style>@page{size:A4;margin:16mm 15mm}*{box-sizing:border-box}body{font:11pt/1.5 ${font};margin:0;color:#111}table{border-collapse:collapse;width:100%}tr{break-inside:avoid}td,th{padding:5px 8px;text-align:start;vertical-align:top}.n{text-align:end;white-space:nowrap}h1{font-size:21pt;margin:0}p{margin:2px 0}.row{display:flex;justify-content:space-between;gap:24px}bdi{unicode-bidi:isolate}${css}</style><body>${body}</body></html>`
const AR = "'Noto Naskh Arabic','DejaVu Sans',sans-serif"

export const LAYOUTS = {
  classic(x) {
    return base('ltr', "'Liberation Sans',Arial,sans-serif", `
<div class="row"><div><h1>${esc(x.s.name_en)}</h1><p>Tax registration ${x.s.tax_no}</p></div><div style="text-align:right"><h1 style="color:#555">INVOICE</h1><p>Invoice no: <b>${esc(x.number)}</b></p><p>Invoice date: ${dates.slash(x.date)}</p><p>Your order: ${x.po}</p></div></div>
<p style="margin:22px 0">Bill to: ${x.b.name_en}, tax registration ${x.b.tax_no}${x.note ? `<br>${esc(x.note)}` : ''}</p>
<table class="t"><thead><tr><th>Code<th>Description<th class="n">Qty<th class="n">Unit price<th class="n">Amount</thead>${x.lines.map((l) => `<tr><td>${l.sku}<td>${esc(l.en)}<td class="n">${l.quantity}<td class="n">${money(l.price)}<td class="n">${money(l.amount)}`).join('')}</table>
<table style="width:45%;margin:14px 0 0 auto"><tr><td>Subtotal<td class="n">${money(x.net)}<tr><td>VAT 14%<td class="n">${money(x.vat)}<tr style="font-weight:700;border-top:2px solid"><td>Total due EGP<td class="n">${money(x.total)}</table>
<p style="margin-top:30px">Please pay within 30 days to IBAN ${spaced(x.iban)}</p>`, '.t th{background:#223;color:#fff}.t td{border-bottom:1px solid #ccc}')
  },
  arabic(x) {
    return base('rtl', AR, `
<div class="row"><div><h1>${esc(x.s.name_ar)}</h1><p>رقم التسجيل الضريبي: <bdi>${x.s.tax_no}</bdi></p></div><div><h1>فاتورة ضريبية</h1><p>رقم الفاتورة: <b><bdi>${esc(x.number)}</bdi></b></p><p>التاريخ: <bdi>${dates.slash(x.date)}</bdi></p><p>أمر الشراء: <bdi>${x.po}</bdi></p></div></div>
<p style="margin:20px 0">العميل: ${x.b.name_ar}، رقم التسجيل الضريبي <bdi>${x.b.tax_no}</bdi></p>
<table border="1"><thead><tr><th>م<th>الصنف<th>الكمية<th>سعر الوحدة<th>الإجمالي</thead>${x.lines.map((l, i) => `<tr><td>${i + 1}<td>${esc(l.ar)}<td>${l.quantity}<td>${money(l.price)}<td>${money(l.amount)}`).join('')}</table>
<div style="width:50%;margin-top:14px"><div class="row"><span>الإجمالي قبل الضريبة</span><span>${money(x.net)}</span></div><div class="row"><span>ضريبة القيمة المضافة 14%</span><span>${money(x.vat)}</span></div><div class="row" style="font-weight:700"><span>الإجمالي المستحق</span><span>${money(x.total)} جنيه</span></div></div>
<p style="margin-top:26px">التحويل على حساب رقم <bdi>${x.iban}</bdi></p>`)
  },
  bilingual(x) {
    return base('ltr', `'Liberation Sans',${AR}`, `
<div style="text-align:center;border:2px solid #0a6;padding:8px"><h1>${esc(x.s.name_en)} <span dir="rtl">${esc(x.s.name_ar)}</span></h1><p>Tax No. ${x.s.tax_no}</p></div>
<table style="margin:16px 0"><tr><td>Invoice No. / <bdi>رقم الفاتورة</bdi><td><b>${esc(x.number)}</b><td>Date / <bdi>التاريخ</bdi><td>${dates.iso(x.date)}<tr><td>Customer / <bdi>العميل</bdi><td>${x.b.name_en} ${x.b.tax_no}<td>P.O. / <bdi>أمر شراء</bdi><td>${x.po}</table>
<table class="t"><thead><tr><th>Item<br>الصنف<th class="n">Quantity<br>الكمية<th class="n">Price<br>السعر<th class="n">Value<br>القيمة</thead>${x.lines.map((l) => `<tr><td>${esc(l.en)}<br><bdi>${esc(l.ar)}</bdi><td class="n">${l.quantity.toLocaleString('en-US')}<td class="n">${money(l.price)}<td class="n">${money(l.amount)}`).join('')}</table>
<table style="width:60%;margin:12px 0 0 auto"><tr><td>Total before tax / <bdi>الإجمالي قبل الضريبة</bdi><td class="n">${money(x.net)}<tr><td>VAT / <bdi>ضريبة القيمة المضافة</bdi><td class="n">${money(x.vat)}<tr style="font-weight:700"><td>Grand total / <bdi>الإجمالي النهائي</bdi><td class="n">${money(x.total)}</table>
<p style="margin-top:20px">IBAN: ${x.iban}</p>`, '.t td,.t th{border:1px solid #0a6}.t th{background:#e6f5ee}')
  },
  digits(x) {
    return base('rtl', AR, `
<h1 style="text-align:center">${esc(x.s.name_ar)}</h1><p style="text-align:center">سجل ضريبي <bdi>${arabicDigits(x.s.tax_no)}</bdi></p>
<div class="row" style="margin:18px 0"><span>فاتورة رقم <bdi>${esc(arabicDigits(x.number))}</bdi></span><span>تحريرًا في <bdi>${arabicDigits(dates.slash(x.date))}</bdi></span><span>أمر توريد <bdi>${x.po}</bdi></span></div>
<p>السادة / ${x.b.name_ar}</p>
<table border="1" style="margin-top:10px"><thead><tr><th>البيان<th>العدد<th>الفئة<th>القيمة</thead>${x.lines.map((l) => `<tr><td>${esc(arabicDigits(l.ar))}<td>${arabicDigits(l.quantity)}<td>${money(l.price, 'ar')}<td>${money(l.amount, 'ar')}`).join('')}</table>
<p style="margin-top:14px">المجموع: ${money(x.net, 'ar')}</p><p>ض.ق.م ١٤٪: ${money(x.vat, 'ar')}</p><p><b>المطلوب سداده: ${money(x.total, 'ar')}</b></p><p>حساب بنكي <bdi>${x.iban}</bdi></p>`)
  },
  boxes(x) {
    return base('ltr', "Georgia,'DejaVu Serif',serif", `
<h1>${esc(x.s.name_en)}</h1><p>${x.s.tax_no}</p>
<table class="b" style="margin:20px 0"><tr><td><small>Invoice number</small><br>${esc(x.number)}<td><small>Issued</small><br>${dates.long(x.date)}<td><small>Purchase order</small><br>${x.po}<td><small>Amount payable</small><br><b>EGP ${money(x.total)}</b></table>
<p>Prepared for ${x.b.name_en}</p>
<table class="t" style="margin-top:12px"><thead><tr><th>Product<th class="n">Units<th class="n">Rate<th class="n">Line total</thead>${x.lines.map((l) => `<tr><td>${esc(l.en)}<br><small>Ref. ${l.sku}</small><td class="n">${l.quantity}<td class="n">${money(l.price)}<td class="n">${money(l.amount)}`).join('')}</table>
<p style="text-align:right;margin-top:14px">Net amount ${money(x.net)}</p><p style="text-align:right">Value added tax (14%) ${money(x.vat)}</p>
<p style="margin-top:20px"><small>Bank transfer</small><br>${spaced(x.iban)}</p>`, '.b td{border:1px solid #999;width:25%}.t th{border-bottom:2px solid}')
  },
  chatty(x) {
    return base('ltr', "'DejaVu Sans',sans-serif", `
<h1 style="font-size:30pt">Hi ${x.b.name_en}!</h1><p>Here is what we baked for you, no. ${esc(x.number)}, ${dates.long(x.date)}.</p><p>You asked for it in ${x.po}.</p>
<table style="margin-top:26px"><thead><tr><th>What we brought<th class="n">How many<th class="n">Each<th class="n">Comes to</thead>${x.lines.map((l) => `<tr><td>${esc(l.en)}<td class="n">${l.quantity}<td class="n">${money(l.price)}<td class="n">${money(l.amount)}`).join('')}</table>
<p style="text-align:right;margin-top:20px">All the goodies ${money(x.net)}</p><p style="text-align:right">The state's share ${money(x.vat)}</p><p style="text-align:right;font-size:16pt"><b>So we'd love to get ${money(x.total)} EGP</b></p>
<p style="margin-top:50px">${esc(x.s.name_en)}, ${x.s.tax_no}<br>${spaced(x.iban)}</p>`)
  },
  scan(x) { return LAYOUTS.classic(x) },
  statement(x) {
    return base('ltr', "'Liberation Sans',Arial,sans-serif", `<h1>${esc(x.s.name_en)}</h1><p>Tax registration ${x.s.tax_no}</p><h2>Statement of account</h2><p>${x.b.name_en}, December 2026</p>
<table border="1"><thead><tr><th>Date<th>Invoice<th class="n">Balance</thead>${x.rows.map((r) => `<tr><td>${r[0]}<td>${r[1]}<td class="n">${r[2]}`).join('')}</table><p>Total outstanding ${x.total}</p><p>This is not an invoice.</p>`)
  },
}

/** Fills in everything a layout needs. */
export function prepare(data, doc) {
  const s = data.suppliers[doc.supplier]
  const common = { ...doc, s, b: data.buyer, iban: doc.iban ?? s.iban }
  if (!doc.lines) return common
  const t = sums(doc)
  return { ...common, ...t, lines: t.lines.map((l) => ({ ...l, en: data.items[l.sku][0], ar: data.items[l.sku][1] })) }
}

/** A page as a phone or an office scanner would see it: a picture, a little crooked and grey. */
export async function toPdf(browser, html, file, scanned = false, tilt = 0.5) {
  const page = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 })
  await page.setContent(html)
  if (scanned) {
    await page.addStyleTag({ content: `html{background:#e9e7e2}body{padding:60px 57px;background:#f4f2ec;min-height:1123px;transform:rotate(${tilt}deg);filter:grayscale(1) contrast(.8) blur(.35px)}` })
    const shot = await page.screenshot({ type: 'jpeg', quality: 55, clip: { x: 0, y: 0, width: 794, height: 1123 } })
    await page.setContent(`<style>@page{size:A4;margin:0}body{margin:0}img{width:210mm;height:296mm;display:block}</style><img src="data:image/jpeg;base64,${shot.toString('base64')}">`)
  }
  await page.pdf({ path: file, preferCSSPageSize: true, printBackground: true })
  await page.close()
}
