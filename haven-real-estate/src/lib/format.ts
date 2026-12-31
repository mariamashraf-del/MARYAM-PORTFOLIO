/** South African style: a space between thousands. */
export const num = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0')
export const rand = (n: number) => `R${num(n)}`
export const randShort = (n: number) => (n >= 1_000_000 ? `R${Number((n / 1_000_000).toFixed(2))}m` : rand(n))
export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`
/** The monthly repayment on a loan, with a fixed yearly rate in percent. */
export function repayment(loan: number, rate: number, years: number) {
  const r = rate / 1200
  const n = years * 12
  return r === 0 ? loan / n : (loan * r) / (1 - (1 + r) ** -n)
}
