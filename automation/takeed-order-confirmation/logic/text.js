// Comparing what people write with what the AI says they wrote.

const numberWords = {
  صفر: 0, واحد: 1, اول: 1, اولي: 1, اتنين: 2, اثنين: 2, تاني: 2, ثاني: 2, تلاته: 3, ثلاثه: 3, تالت: 3, ثالث: 3, اربعه: 4, رابع: 4,
  خمسه: 5, خامس: 5, سته: 6, سادس: 6, سبعه: 7, سابع: 7, تمانيه: 8, ثمانيه: 8, تامن: 8, ثامن: 8, تسعه: 9, تاسع: 9, عشره: 10, عاشر: 10,
  one: 1, first: 1, two: 2, second: 2, three: 3, third: 3, four: 4, fourth: 4, five: 5, fifth: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
}

/** Removes the differences that don't matter in Arabic writing: diacritics, hamza forms, Arabic digits, punctuation. */
export function plain(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const bare = (w) => { const x = w.replace(/^(?:وال|بال|فال|كال|لل|ال)(?=.{2})/, ''); return String(numberWords[x] ?? x) }
export const words = (text) => plain(text).split(' ').filter(Boolean).map(bare)

/** True when a value is really in the customer's text. Every number must be there, and at least two thirds of the words. */
export function isGrounded(value, source) {
  const said = new Set(words(source))
  const has = (w) => said.has(w) || (w.length > 3 && [...said].some((s) => s.length > 3 && (s.endsWith(w) || w.endsWith(s))))
  const all = words(value)
  const numbers = all.filter((w) => /\d/.test(w))
  const rest = all.filter((w) => !/\d/.test(w))
  return all.length > 0 && numbers.every((n) => said.has(n)) && rest.filter(has).length >= Math.ceil((rest.length * 2) / 3)
}
