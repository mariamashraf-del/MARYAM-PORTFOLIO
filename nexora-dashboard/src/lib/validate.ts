export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())
/** A whole number from text, or null. */
export const whole = (v: string) => (/^\d{1,7}$/.test(v.trim()) ? Number(v) : null)
export const focusError = (form: HTMLFormElement | null) => { requestAnimationFrame(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()) }
