// Layouts written after the rules were finished, to see how the rules cope with the unknown.
import { money } from '../scripts/layouts.mjs'

const page = (dir, font, body, css = '') => `<!doctype html><html dir="${dir}"><meta charset="utf-8"><style>@page{size:A4;margin:14mm}*{box-sizing:border-box}body{font:10.5pt/1.55 ${font};margin:0;color:#111}table{border-collapse:collapse;width:100%}td,th{padding:6px;text-align:start}.n{text-align:end}p{margin:3px 0}${css}</style><body>${body}</body></html>`
const AR = "'Noto Naskh Arabic','DejaVu Sans',sans-serif", EN = "'Liberation Sans',Arial,sans-serif"
const day = (d) => d.split('-').reverse().join('-')

export const FRESH = {
  // "Invoice #", "Ext.", sums under the table without lines
  workshop: (x) => page('ltr', "'Liberation Mono',monospace", `
<p>${x.s.name_en.toUpperCase()}</p><p>TRN ${x.s.tax_no}</p><p style="font-size:16pt">Invoice # ${x.number}</p><p>Date of issue ${day(x.date)}</p><p>PO ref ${x.po}</p>
<table style="margin-top:18px"><tr><th>Part<th class="n">Pcs<th class="n">Unit cost<th class="n">Ext. amount</tr>${x.lines.map((l) => `<tr><td>${l.en}<td class="n">${l.quantity}<td class="n">${money(l.price, 'plain')}<td class="n">${money(l.amount, 'plain')}`).join('')}</table>
<table style="width:50%;margin-top:16px"><tr><td>Net<td class="n">${money(x.net, 'plain')}<tr><td>Sales tax<td class="n">${money(x.vat, 'plain')}<tr><td>PLEASE PAY<td class="n">${money(x.total, 'plain')}</table><p>Acc. ${x.iban}</p>`),
  // Arabic, other words for everything, the amount first
  sales: (x) => page('rtl', AR, `
<div style="display:flex;justify-content:space-between"><b>${x.s.name_ar}</b><b>فاتورة مبيعات</b><span>مسلسل: <bdi>${x.number}</bdi></span></div><p>بطاقة ضريبية <bdi>${x.s.tax_no}</bdi></p><p>تاريخ الإصدار <bdi>${day(x.date)}</bdi></p><p>بناءً على طلبكم <bdi>${x.po}</bdi></p>
<table border="1" style="margin-top:14px"><tr><th>الجملة<th>الثمن<th>عدد<th>الوصف</tr>${x.lines.map((l) => `<tr><td>${money(l.amount)}<td>${money(l.price)}<td>${l.quantity}<td>${l.ar}`).join('')}</table>
<p>جملة الأصناف ${money(x.net)}</p><p>يضاف ضريبة 14% ${money(x.vat)}</p><p><b>صافي المطلوب ${money(x.total)}</b></p><p><bdi>${x.iban}</bdi></p>`),
  // No table titles at all
  letter: (x) => page('ltr', "Georgia,'DejaVu Serif',serif", `
<p>${x.s.name_en}, tax number ${x.s.tax_no}</p><p style="margin-top:26px">${x.date}</p><p style="margin-top:14px"><b>Bill ${x.number}</b> for your order ${x.po}</p>
<table style="margin-top:14px">${x.lines.map((l) => `<tr><td>${l.quantity} x<td>${l.en}<td class="n">at ${money(l.price)}<td class="n">${money(l.amount)}`).join('')}</table>
<p class="n">${money(x.net)} plus 14% VAT ${money(x.vat)}</p><p class="n"><b>makes ${money(x.total)}</b></p><p>${x.iban}</p>`),
  // Price before quantity, European commas, two dates
  import: (x) => page('ltr', EN, `
<table><tr><td><b>${x.s.name_en}</b><br>VAT reg. ${x.s.tax_no}<td class="n">Invoice number<br><b>${x.number}</b><td class="n">Invoice date<br><b>${day(x.date)}</b><td class="n">Due date<br>31-12-2027</table><p>Order ${x.po}</p>
<table border="1" style="margin-top:16px"><tr><th>#<th>Product<th class="n">Price<th class="n">Quantity<th class="n">Total</tr>${x.lines.map((l, i) => `<tr><td>${i + 1}<td>${l.en}<td class="n">${money(l.price, 'de')}<td class="n">${l.quantity}<td class="n">${money(l.amount, 'de')}`).join('')}</table>
<table style="width:45%;margin:12px 0 0 auto"><tr><td>Net total<td class="n">${money(x.net, 'de')}<tr><td>VAT<td class="n">${money(x.vat, 'de')}<tr><td><b>Amount due</b><td class="n"><b>${money(x.total, 'de')}</b></table><p>IBAN ${x.iban}</p>`),
}

// Written after the last change to the code, and measured once.
export const LAST = {
  // Arabic, every label above its value, currency behind the amounts
  stacked: (x) => page('rtl', AR, `
<h2>${x.s.name_ar}</h2><table><tr><td>رقم الفاتورة<br><b><bdi>${x.number}</bdi></b><td>تاريخ الفاتورة<br><b><bdi>${x.date.split('-').reverse().join('/')}</bdi></b><td>أمر الشراء<br><b><bdi>${x.po}</bdi></b><td>الرقم الضريبي<br><b><bdi>${x.s.tax_no}</bdi></b></table>
<table style="margin-top:20px" class="t"><tr><th>الوصف<th>السعر<th>الكمية<th>الإجمالي</tr>${x.lines.map((l) => `<tr><td>${l.ar}<td>${money(l.price)}<td>${l.quantity}<td>${money(l.amount)}`).join('')}</table>
<table style="width:55%;margin-top:16px"><tr><td>المجموع الفرعي<td>${money(x.net)} ج.م<tr><td>ضريبة القيمة المضافة<td>${money(x.vat)} ج.م<tr><td><b>الإجمالي شامل الضريبة</b><td><b>${money(x.total)} ج.م</b></table><p>IBAN <bdi>${x.iban}</bdi></p>`, '.t td,.t th{border-bottom:1px solid #aaa}'),
  // English, the total first and large, quantity and unit in one column
  modern: (x) => page('ltr', EN, `
<div style="display:flex;justify-content:space-between"><div><h2 style="margin:0">${x.s.name_en}</h2><p>Tax ID: ${x.s.tax_no}</p></div><div class="n"><p>Balance due</p><p style="font-size:22pt">${money(x.total)}</p></div></div>
<p>Inv. no. ${x.number}</p><p>Dated ${Number(x.date.slice(8))} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(x.date.slice(5, 7)) - 1]} ${x.date.slice(0, 4)}</p><p>Customer order ${x.po}</p>
<table style="margin-top:18px"><tr style="background:#eee"><th>Details<th class="n">Quantity<th class="n">Price each<th class="n">Line value</tr>${x.lines.map((l) => `<tr><td>${l.en}<td class="n">${l.quantity} pcs<td class="n">${money(l.price)}<td class="n">${money(l.amount)}`).join('')}</table>
<table style="width:40%;margin:14px 0 0 auto"><tr><td>Excl. VAT<td class="n">${money(x.net)}<tr><td>VAT (14%)<td class="n">${money(x.vat)}<tr><td><b>Total</b><td class="n"><b>${money(x.total)}</b></table><p>Pay to ${x.iban}</p>`),
}
