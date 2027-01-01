// Writes the n8n workflows in workflows/n8n/ from the code in logic/.
//   node workflows/build.mjs          write the files
//   node workflows/build.mjs --check  fail if the files are out of date
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('..', import.meta.url)
const out = new URL('workflows/n8n/', root)
const logic = (...files) => files.map((f) => `// From logic/${f}.js. Edit it there, then run: npm run build:workflows\n${readFileSync(new URL(`logic/${f}.js`, root), 'utf8').replace(/^import .*\n/gm, '').replace(/^export \{.*\n?/gm, '').replace(/^export /gm, '').trim()}`).join('\n\n')

const PG = { postgres: { id: 'takeedPostgres01', name: 'Takeed database' } }
const header = (id, name) => ({ httpHeaderAuth: { id, name } })
const ID = { inbox: 'takeedInbox00001', order: 'takeedNewOrder01', message: 'takeedMessage001', action: 'takeedAction0001', read: 'takeedReader0001', act: 'takeedCarryOut01', send: 'takeedWhatsApp01', ship: 'takeedCourier001', error: 'takeedErrors0001' }

const at = (x, y = 0) => [x * 220, y * 180]
const node = (name, type, typeVersion, position, parameters, more = {}) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), name, type: `n8n-nodes-base.${type}`, typeVersion, position, parameters, ...more })
const sql = (name, pos, query, args, more) => node(name, 'postgres', 2.6, pos, { operation: 'executeQuery', query, options: args ? { queryReplacement: `={{ [${args}] }}` } : {} }, { credentials: PG, retryOnFail: true, maxTries: 3, waitBetweenTries: 1000, ...more })
const code = (name, pos, js) => node(name, 'code', 2, pos, { jsCode: js })
const when = (name, pos, expr) => node(name, 'if', 2.2, pos, { conditions: { options: { caseSensitive: true, typeValidation: 'loose', version: 2 }, combinator: 'and', conditions: [{ id: '1', leftValue: `={{ ${expr} }}`, rightValue: true, operator: { type: 'boolean', operation: 'true', singleValue: true } }] }, looseTypeValidation: true, options: {} })
const call = (name, pos, id, more) => node(name, 'executeWorkflow', 1.2, pos, { workflowId: { __rl: true, value: id, mode: 'id' }, workflowInputs: { mappingMode: 'defineBelow', value: {} }, mode: 'once', options: { waitForSubWorkflow: true } }, more)
const input = (pos = at(0)) => node('Start', 'executeWorkflowTrigger', 1.1, pos, { inputSource: 'passthrough' })
const post = (name, pos, url, body, credentials, headers, timeout = 15000) => node(name, 'httpRequest', 4.2, pos, {
  method: 'POST', url, authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
  ...(headers && { sendHeaders: true, headerParameters: { parameters: headers } }),
  sendBody: true, specifyBody: 'json', jsonBody: body, options: { timeout, response: { response: { fullResponse: true, neverError: true, responseFormat: 'json' } } },
}, { credentials, retryOnFail: true, maxTries: 2, waitBetweenTries: 1000, onError: 'continueRegularOutput' })
const note = (name, pos, width, height, content) => node(name, 'stickyNote', 1, pos, { content, width, height, color: 7 })
const link = (...pairs) => {
  const c = {}
  for (const [from, to, output = 0] of pairs) { const o = ((c[from] ??= { main: [] }).main); while (o.length <= output) o.push([]); o[output].push({ node: to, type: 'main', index: 0 }) }
  return c
}
const flow = (id, name, nodes, connections, settings = {}) => ({ id, name, active: true, nodes, connections, settings: { executionOrder: 'v1', timezone: 'UTC', saveDataSuccessExecution: 'none', saveDataErrorExecution: 'all', ...(id !== ID.error && { errorWorkflow: ID.error }), ...settings }, tags: [] })

const flows = {
  '1-inbox': flow(ID.inbox, 'Takeed 1. Inbox', [
    note('About the inbox', at(-0.4, -2.1), 780, 220, '## Inbox\nThe hub has already checked and stored every event. This flow takes them one at a time, in order for each customer, until none are left.\n\nAn event that fails is tried three times. Then its order goes to a person.'),
    node('Hub calls', 'webhook', 2, at(0), { httpMethod: 'POST', path: 'takeed-inbox', authentication: 'headerAuth', responseMode: 'onReceived', options: {} }, { webhookId: 'takeed-inbox', credentials: header('takeedHook000001', 'Takeed hub') }),
    node('Every minute', 'scheduleTrigger', 1.2, at(0, 1), { rule: { interval: [{ field: 'minutes', minutesInterval: 1 }] } }),
    sql('Add timers that are due', at(1, 0.5), 'select takeed.queue_due()'),
    sql('Take the next event', at(2, 0.5), 'select takeed.take_event() as event'),
    when('Is there one?', at(3, 0.5), '!!$json.event.event_id'),
    code('Open it', at(4, 0.5), 'return [{ json: $input.first().json.event }]'),
    node('What is it?', 'switch', 3.2, at(5, 0.5), { mode: 'expression', numberOutputs: 4, output: "={{ ({ order: 0, message: 1, status: 3 })[$json.kind] ?? 2 }}" }),
    call('New order', at(6.3, -1), ID.order, { onError: 'continueErrorOutput' }),
    call('Customer message', at(6.3, 0), ID.message, { onError: 'continueErrorOutput' }),
    call('Timer, courier or office', at(6.3, 1), ID.action, { onError: 'continueErrorOutput' }),
    sql('Save the receipt', at(6.3, 2), 'select takeed.message_status($1::jsonb)', 'JSON.stringify($json)', { onError: 'continueErrorOutput' }),
    sql('Mark as done', at(8, 0), 'select takeed.finish_event($1::bigint, null)', "$('Open it').first().json.event_id"),
    sql('Try again later', at(8, 1.2), 'select takeed.finish_event($1::bigint, $2::text)', "$('Open it').first().json.event_id, String($json.error?.message ?? $json.error ?? 'Unknown error')"),
  ], link(['Hub calls', 'Add timers that are due'], ['Every minute', 'Add timers that are due'], ['Add timers that are due', 'Take the next event'], ['Take the next event', 'Is there one?'], ['Is there one?', 'Open it'], ['Open it', 'What is it?'],
    ['What is it?', 'New order', 0], ['What is it?', 'Customer message', 1], ['What is it?', 'Timer, courier or office', 2], ['What is it?', 'Save the receipt', 3],
    ...['New order', 'Customer message', 'Timer, courier or office', 'Save the receipt'].flatMap((n) => [[n, 'Mark as done', 0], [n, 'Try again later', 1]]), ['Mark as done', 'Take the next event'], ['Try again later', 'Take the next event'])),

  '2-new-order': flow(ID.order, 'Takeed 2. New order', [
    note('About new orders', at(-0.4, -1.8), 900, 180, '## New order\nReads the typed address, scores the risk and chooses: ship it, ask the customer, or give it to a person. The rules are in `logic/rules.js`.'),
    input(),
    sql('Store the order', at(1), 'select takeed.start_order($1::jsonb) as c', 'JSON.stringify($json)'),
    code('Prepare the address', at(2), `const { c } = $input.first().json\nconst day = new Intl.DateTimeFormat('en-CA', { timeZone: c.settings.time_zone }).format(new Date(c.now))\nreturn [{ json: { task: 'address', text: c.event.address_text, asked: null, today: day, settings: c.settings } }]`),
    call('Read the address', at(3), ID.read),
    code('Decide', at(4), `${logic('text', 'rules')}\n\nconst { c } = $('Store the order').first().json\nconst decision = decideNewOrder({ ...c, reading: $input.first().json })\nreturn [{ json: { ...decision, order_id: c.order.id, event_id: c.event.event_id } }]`),
    call('Carry it out', at(5), ID.act),
  ], link(['Start', 'Store the order'], ['Store the order', 'Prepare the address'], ['Prepare the address', 'Read the address'], ['Read the address', 'Decide'], ['Decide', 'Carry it out'])),

  '3-customer-message': flow(ID.message, 'Takeed 3. Customer message', [
    note('About messages', at(-0.4, -2), 900, 200, '## Customer message\nButtons need no AI. Written replies are read by the AI, checked, and then the rules decide. If the AI is down or answers nonsense, a person gets the order.'),
    input(),
    sql('Find the order', at(1), 'select takeed.start_message($1::jsonb) as c', 'JSON.stringify($json)'),
    when('Is there an order?', at(2), '!!$json.c.order'),
    when('Written in words?', at(3, -0.5), "$json.c.event.type === 'text'"),
    code('Prepare the text', at(4, -1), `const { c } = $input.first().json\nconst day = new Intl.DateTimeFormat('en-CA', { timeZone: c.settings.time_zone }).format(new Date(c.now))\nconst asked = { confirm: 'Shall we send the order?', address: 'Please write the missing address details.', day: 'Which day should it arrive?' }[c.order.asked] ?? null\nreturn [{ json: { task: 'reply', text: c.event.text, asked, today: day, settings: c.settings } }]`),
    call('Read the reply', at(5, -1), ID.read),
    code('Decide', at(6, -0.5), `${logic('text', 'rules')}\n\nconst { c } = $('Find the order').first().json\nconst reading = c.event.type === 'text' ? $input.first().json : null\nconst decision = decideMessage({ ...c, reading })\nreturn [{ json: { ...decision, order_id: c.order.id, event_id: c.event.event_id } }]`),
    call('Carry it out', at(7, -0.5), ID.act),
    node('Nothing to do', 'noOp', 1, at(3, 0.6), {}),
  ], link(['Start', 'Find the order'], ['Find the order', 'Is there an order?'], ['Is there an order?', 'Written in words?', 0], ['Is there an order?', 'Nothing to do', 1], ['Written in words?', 'Prepare the text', 0], ['Written in words?', 'Decide', 1], ['Prepare the text', 'Read the reply'], ['Read the reply', 'Decide'], ['Decide', 'Carry it out'])),

  '4-timers-courier-office': flow(ID.action, 'Takeed 4. Timers, courier and office', [
    note('About actions', at(-0.4, -1.8), 900, 180, '## Timers, courier and office\nReminders, delivery results and the decisions people make in the office all follow the same path as everything else.'),
    input(),
    sql('Find the order', at(1), 'select takeed.start_action($1::jsonb) as c', 'JSON.stringify($json)', { alwaysOutputData: true }),
    when('Found?', at(2), '!!$json.c?.order'),
    code('Decide', at(3, -0.4), `${logic('text', 'rules')}\n\nconst { c } = $input.first().json\nreturn [{ json: { ...decideAction(c), order_id: c.order.id, event_id: c.event.event_id } }]`),
    call('Carry it out', at(4, -0.4), ID.act),
    node('Not ours', 'noOp', 1, at(3, 0.6), {}),
  ], link(['Start', 'Find the order'], ['Find the order', 'Found?'], ['Found?', 'Decide', 0], ['Found?', 'Not ours', 1], ['Decide', 'Carry it out'])),

  '5-read-with-ai': flow(ID.read, 'Takeed 5. Read text with AI', [
    note('About reading', at(-0.4, -2), 900, 200, '## Read text with AI\nWorks with any service that speaks the OpenAI chat format. Only the text, our question and the date are sent: no name, phone number or order.\n\nThe answer is checked before anyone uses it. An address part that is not in the customer\'s text is dropped.'),
    input(),
    code('Write the request', at(1), `${logic('text', 'reader')}\n\nconst j = $input.first().json\nreturn [{ json: { url: j.settings.ai_url, body: buildRequest({ ...j, model: j.settings.ai_model }) } }]`),
    post('Ask the AI', at(2), '={{ $json.url }}/chat/completions', '={{ JSON.stringify($json.body) }}', header('takeedReader0001', 'Takeed AI'), null, 30000),
    code('Check the answer', at(3), `${logic('text', 'reader')}\n\nconst answer = $input.first().json\nconst code = Number(answer.statusCode ?? 0)\nconst result = code >= 200 && code < 300 ? readAnswer(answer.body?.choices?.[0]?.message?.content, $('Start').first().json.text, $('Start').first().json.today) : { ok: false, error: code ? \`The AI service answered with status \${code}.\` : 'The AI service did not answer.' }\nreturn [{ json: result }]`),
  ], link(['Start', 'Write the request'], ['Write the request', 'Ask the AI'], ['Ask the AI', 'Check the answer'])),

  '6-carry-out': flow(ID.act, 'Takeed 6. Carry out a decision', [
    note('About decisions', at(-0.4, -2), 900, 200, '## Carry out a decision\nThe database changes the order in one transaction and refuses steps that are not allowed. It also remembers the decision, so a retry goes on from here and does not decide twice.'),
    input(),
    sql('Save the decision', at(1), 'select takeed.apply_decision($1::jsonb) as c', 'JSON.stringify($json)'),
    when('Write to the customer?', at(2), '!!$json.c.decision.say && !$json.c.decision.skip'),
    call('Send on WhatsApp', at(3, -0.6), ID.send),
    when('Ready to ship?', at(4, 0), "!!$('Save the decision').first().json.c.decision.ship"),
    code('Pass it on', at(5, -0.4), "return [{ json: { order_id: $('Save the decision').first().json.c.order.id } }]"),
    call('Ship it', at(6, -0.4), ID.ship),
    node('Finished', 'noOp', 1, at(5, 0.6), {}),
  ], link(['Start', 'Save the decision'], ['Save the decision', 'Write to the customer?'], ['Write to the customer?', 'Send on WhatsApp', 0], ['Write to the customer?', 'Ready to ship?', 1], ['Send on WhatsApp', 'Ready to ship?'], ['Ready to ship?', 'Pass it on', 0], ['Ready to ship?', 'Finished', 1], ['Pass it on', 'Ship it'])),

  '7-send-whatsapp': flow(ID.send, 'Takeed 7. Send a WhatsApp message', [
    note('About sending', at(-0.4, -2.1), 900, 220, '## Send a WhatsApp message\nAll texts are in `logic/messages.js`. Within 24 hours of the customer\'s last message this sends free text and buttons. Later it uses an approved template.\n\nEach message is reserved in the database first, so a retry never sends it twice.'),
    input(),
    code('Write the message', at(1), `${logic('messages')}\n\nconst { c } = $input.first().json\nconst m = buildMessage(c.decision.say, c)\nif (!m.request) throw new Error(m.problem)\nreturn [{ json: { to: c.customer.phone, order_id: c.order.id, key: c.decision.say, body: m.text, dedupe: \`\${c.decision.event_id}:\${c.decision.say}\`, request: m.request, url: \`\${c.settings.whatsapp_url}/\${c.settings.whatsapp_phone_id}/messages\` } }]`),
    sql('Reserve it', at(2), 'select takeed.queue_message($1::jsonb) as m', 'JSON.stringify($json)'),
    when('Still to send?', at(3), '$json.m.send'),
    post('Send', at(4, -0.5), '={{ $json.m.url }}', '={{ JSON.stringify($json.m.request) }}', header('takeedWhatsApp01', 'Takeed WhatsApp')),
    code('Check the answer', at(5, -0.5), `const a = $input.first().json\nconst id = a.body?.messages?.[0]?.id\nif (!id) throw new Error(\`WhatsApp did not take the message: \${a.body?.error?.message ?? a.error?.message ?? 'status ' + a.statusCode}\`)\nreturn [{ json: { message_id: $('Reserve it').first().json.m.message_id, wa_id: id } }]`),
    sql('Save its number', at(6, -0.5), 'select takeed.message_sent($1::bigint, $2::text)', '$json.message_id, $json.wa_id'),
    node('Already sent', 'noOp', 1, at(4, 0.6), {}),
  ], link(['Start', 'Write the message'], ['Write the message', 'Reserve it'], ['Reserve it', 'Still to send?'], ['Still to send?', 'Send', 0], ['Still to send?', 'Already sent', 1], ['Send', 'Check the answer'], ['Check the answer', 'Save its number'])),

  '8-ship': flow(ID.ship, 'Takeed 8. Ship an order', [
    note('About shipping', at(-0.4, -2), 900, 200, '## Ship an order\nIf the courier is down, this tries again after longer and longer waits. If the courier refuses, a person gets the order.\n\nThe idempotency key makes sure that a repeated request never creates a second parcel.'),
    input(),
    sql('Load the order', at(1), 'select takeed.start_action($1::jsonb) as c', 'JSON.stringify($json)'),
    code('Is it time?', at(2), `${logic('text', 'rules')}\n\nconst { c } = $input.first().json\nconst { order, customer, settings } = c\nconst w = shipWhen(c)\nreturn [{ json: { ...w, c, later: { order_id: order.id, to: null, actor: 'system', set: { next_action_at: w.at }, note: 'Waiting for the day the customer chose' },\n  request: { reference: order.shop_order_id, recipient: { name: customer.name, phone: customer.phone }, address: order.address, address_text: order.address_text, cash_on_delivery: order.payment === 'cod' ? order.total : 0, currency: order.currency, deliver_on: order.deliver_on } } }]`),
    when('Ship now?', at(3), '$json.ship'),
    post('Book the courier', at(4, -0.6), '={{ $json.c.settings.courier_url }}/shipments', '={{ JSON.stringify($json.request) }}', header('takeedCourier001', 'Takeed courier'), [{ name: 'Idempotency-Key', value: '=takeed-{{ $json.c.order.id }}' }]),
    code('Read the answer', at(5, -0.6), `${logic('text', 'rules')}\n\nconst { c } = $('Is it time?').first().json\nreturn [{ json: { order_id: c.order.id, ...decideShipment(c, $input.first().json) } }]`),
    when('Is there a later day?', at(4, 0.7), '!!$json.at'),
    code('Set a timer', at(5, 0.5), 'return [{ json: $input.first().json.later }]'),
    sql('Save the result', at(6.2, 0), 'select takeed.apply_decision($1::jsonb)', 'JSON.stringify($json)'),
    node('Nothing to ship', 'noOp', 1, at(5, 1.5), {}),
  ], link(['Start', 'Load the order'], ['Load the order', 'Is it time?'], ['Is it time?', 'Ship now?'], ['Ship now?', 'Book the courier', 0], ['Ship now?', 'Is there a later day?', 1], ['Book the courier', 'Read the answer'], ['Read the answer', 'Save the result'], ['Is there a later day?', 'Set a timer', 0], ['Is there a later day?', 'Nothing to ship', 1], ['Set a timer', 'Save the result'])),

  '9-errors': flow(ID.error, 'Takeed 9. Record errors', [
    note('About errors', at(-0.4, -1.6), 640, 160, '## Record errors\nn8n starts this when any other flow stops. The office page shows what it saves.'),
    node('When a flow fails', 'errorTrigger', 1, at(0), {}),
    sql('Save the error', at(1), 'select takeed.record_error($1::jsonb)', 'JSON.stringify({ workflow: $json.workflow?.name, node: $json.execution?.lastNodeExecuted, message: $json.execution?.error?.message ?? $json.trigger?.error?.message })'),
  ], link(['When a flow fails', 'Save the error'])),
}

const check = process.argv.includes('--check')
let stale = 0
mkdirSync(out, { recursive: true })
for (const [file, f] of Object.entries(flows)) {
  const path = fileURLToPath(new URL(`${file}.json`, out))
  const text = `${JSON.stringify(f, null, 2)}\n`
  if (check) { if (!existsSync(path) || readFileSync(path, 'utf8') !== text) { stale++; console.error(`${file}.json is out of date. Run: npm run build:workflows`) } }
  else writeFileSync(path, text)
}
if (check && stale) process.exit(1)
console.log(check ? 'The workflow files match the code.' : `Wrote ${Object.keys(flows).length} workflows.`)
