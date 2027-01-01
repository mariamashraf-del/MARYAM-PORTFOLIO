#!/bin/sh
# Loads the credentials and workflows into n8n, then ends. Runs before n8n starts, every time.
set -eu
umask 077
node -e '
const e = process.env
const key = (id, name, header, value) => ({ id, name, type: "httpHeaderAuth", data: { name: header, value } })
require("fs").writeFileSync("/tmp/credentials.json", JSON.stringify([
  { id: "takeedPostgres01", name: "Takeed database", type: "postgres", data: { host: "postgres", port: 5432, database: "takeed", user: "takeed_flow", password: e.FLOW_DB_PASSWORD, ssl: "disable", maxConnections: 20 } },
  key("takeedHook000001", "Takeed hub", "X-Takeed-Key", e.FLOW_KEY),
  key("takeedWhatsApp01", "Takeed WhatsApp", "Authorization", "Bearer " + e.WHATSAPP_TOKEN),
  key("takeedReader0001", "Takeed AI", "Authorization", "Bearer " + e.AI_KEY),
  key("takeedCourier001", "Takeed courier", "Authorization", "Bearer " + e.COURIER_KEY),
]))'
n8n import:credentials --input=/tmp/credentials.json
rm -f /tmp/credentials.json
n8n import:workflow --separate --input=/workflows

# Publishing makes the imported version the live one. Flows that others call go first.
for id in takeedErrors0001 takeedReader0001 takeedWhatsApp01 takeedCourier001 takeedCarryOut01 takeedNewOrder01 takeedMessage001 takeedAction0001 takeedInbox00001; do
  n8n publish:workflow --id="$id"
done
