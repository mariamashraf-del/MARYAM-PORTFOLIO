// Does search by meaning find the right sentence, and how close is close enough?
// EMBED_URL=http://localhost:11434/v1 EMBED_MODEL=embeddinggemma node eval/meaning.ts
import { writeFileSync } from 'node:fs'
import { embed } from '../server/embed.ts'
import { CLOSE } from '../server/search.ts'

const lines = ['المطبخ مفتوح على الريسبشن.', 'مطبخ مقفول بشباك وباب خدمة.', 'فيه أوضة مكتب صغيرة جنب المدخل.', 'أوضة النوم الرئيسية بحمام ودريسنج.', 'أرضيات خشب في الأوض ورخام في الريسبشن.', 'السقف عالي، 3.4 متر.', 'تكييف في كل الأوض.', 'فيه أوضة غسيل ومخزن.', 'عداد كهربا وغاز باسم المالك.', 'البلكونة مقفولة زجاج وتنفع أوضة معيشة.', 'المبنى من التسعينات وواجهته اتجددت.', 'الجيران مقيمين من سنين.',
  'مدرسة دولية على بعد خمس دقايق مشي.', 'الشارع جانبي ومفيهوش حركة عربيات.', 'محطة المترو على بعد 400 متر.', 'مكان خاص في الجراج تحت العمارة.', 'أمن على البوابة وكاميرات 24 ساعة.', 'سوبر ماركت وصيدلية تحت البيت.']
// [wish, lines that answer it; none means that nothing should be shown]
const wishes: [string, number[]][] = [
  ['مكان أشتغل فيه من البيت', [2]], ['سقف عالي', [5]], ['مطبخ مفتوح', [0]], ['مكان للغسالة', [7]], ['باركيه', [4]], ['الجو فيها ساقعة في الصيف', [6]], ['حمام جوه أوضة النوم', [3]], ['عداد غاز', [8]],
  ['a home office', [2]], ['high ceilings', [5]], ['air conditioning', [6]], ['room for storage', [7]], ['wooden floors', [4]], ['en-suite bathroom', [3]], ['friendly neighbours', [11]], ['separate kitchen', [1]],
  ['مدفأة', []], ['شاطئ خاص', []], ['helipad', []], ['ملعب تنس', []], ['a wine cellar', []], ['إنترنت فايبر', []],
]
const t0 = performance.now()
const [L, W] = [await embed(lines, 'home', 60_000), await embed(wishes.map((w) => w[0]), 'wish', 60_000)].map((x) => x.map((v) => JSON.parse(v) as number[]))
const rows = W.map((v, i) => { const s = L.map((l, n) => ({ n, near: l.reduce((a, x, k) => a + x * v[k], 0) })).sort((a, b) => b.near - a.near)[0]; return { wish: wishes[i][0], right: wishes[i][1].includes(s.n), exists: wishes[i][1].length > 0, near: Number(s.near.toFixed(3)), line: lines[s.n] } })
const at = (c: number) => { const shown = rows.filter((r) => r.near >= c); return { from: c, shown: shown.length, right: shown.filter((r) => r.right).length, wrong: shown.filter((r) => !r.right).length } }
for (const r of rows) console.log(r.right ? 'right' : r.exists ? 'WRONG' : 'none ', r.near, r.wish, '|', r.line)
const result = { model: process.env.EMBED_MODEL, wishes: rows.length, with_an_answer: rows.filter((r) => r.exists).length, best_line_is_right: rows.filter((r) => r.right).length, used: at(CLOSE), other_limits: [0.2, 0.25, 0.3, 0.35, 0.4, 0.45].map(at), seconds: Number(((performance.now() - t0) / 1000).toFixed(1)) }
console.log(JSON.stringify(result, null, 1))
try { writeFileSync(new URL('results/meaning.json', import.meta.url), `${JSON.stringify({ ...result, rows }, null, 1)}\n`) } catch { /* read-only folder */ }
