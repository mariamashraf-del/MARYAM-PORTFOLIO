export function download(name: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function toCsv(rows: (string | number)[][]) {
  const cell = (v: string | number) => {
    if (typeof v === 'number') return String(Math.round(v * 10000) / 10000)
    // Spreadsheets run text that starts with these signs as a formula.
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  return `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`
}
