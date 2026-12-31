export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())
export const isPhone = (v: string) => /^\+?[\d\s()-]+$/.test(v.trim()) && v.replace(/\D/g, '').length >= 9 && v.replace(/\D/g, '').length <= 15
/** A whole number from text that may have spaces, or null. */
export const whole = (v: string) => { const t = v.replace(/[\s\u00a0,]/g, ''); return /^\d{1,10}$/.test(t) ? Number(t) : null }
export const focusError = (form: HTMLFormElement | null) => { requestAnimationFrame(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()) }
