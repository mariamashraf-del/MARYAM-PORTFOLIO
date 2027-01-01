// Adds the two properties that Wusla uses to find its own contacts and deals again. Safe to run twice.
// HUBSPOT_TOKEN=... node scripts/hubspot-properties.ts
const base = process.env.HUBSPOT_URL || 'https://api.hubapi.com'
const wanted = [
  ['contacts', { name: 'wusla_phone', label: 'Wusla phone', groupName: 'contactinformation', type: 'string', fieldType: 'text', hasUniqueValue: true }],
  ['deals', { name: 'wusla_lead', label: 'Wusla lead', groupName: 'dealinformation', type: 'string', fieldType: 'text', hasUniqueValue: true }],
] as const
for (const [type, property] of wanted) {
  const r = await fetch(`${base}/crm/v3/properties/${type}`, { method: 'POST', headers: { Authorization: `Bearer ${process.env.HUBSPOT_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(property) })
  if (!r.ok && r.status !== 409) { console.error(`${property.name}: status ${r.status}`, await r.text()); process.exit(1) }
  console.log(`${property.name}: ${r.ok ? 'added' : 'exists already'}`)
}
