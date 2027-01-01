const need = (k: string) => process.env[k] || (() => { throw new Error(`${k} is missing. Run the setup script, or add it to .env.`) })()
const env = process.env
export const config = {
  demo: env.DEMO === '1',
  tz: env.TIME_ZONE || 'Africa/Cairo',
  /** 60 in real use. The demo lets a minute pass in two seconds. */
  minute: Number(env.MINUTE_SECONDS || 60) * 1000,
  acceptMinutes: Number(env.ACCEPT_MINUTES || 15),
  alwaysOpen: env.ALWAYS_OPEN === '1',
  publicUrl: (env.PUBLIC_URL || 'http://localhost:8200').replace(/\/$/, ''),
  embed: env.EMBED_MODEL ? { url: env.EMBED_URL || env.AI_URL!, model: env.EMBED_MODEL, key: env.EMBED_KEY || env.AI_KEY || 'none' } : null,
  hubspot: { url: env.HUBSPOT_URL || 'https://api.hubapi.com', token: () => need('HUBSPOT_TOKEN'), secret: () => need('HUBSPOT_CLIENT_SECRET'), pipeline: env.HUBSPOT_PIPELINE || 'default', stageNew: env.HUBSPOT_STAGE_NEW || 'appointmentscheduled', stageAccepted: env.HUBSPOT_STAGE_ACCEPTED || 'qualifiedtobuy', stageLost: env.HUBSPOT_STAGE_LOST || 'closedlost' },
  whatsapp: { url: env.WHATSAPP_URL || '', phoneId: env.WHATSAPP_PHONE_ID || '', token: () => need('WHATSAPP_TOKEN'), secret: () => need('WHATSAPP_APP_SECRET'), verify: () => need('WHATSAPP_VERIFY_TOKEN') },
  portalSecret: () => need('PORTAL_SECRET'),
}
