#!/bin/sh
# Creates one role per service, each with only the access it needs, and a separate database for n8n itself.
set -eu
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -v flow="$FLOW_DB_PASSWORD" -v hub="$HUB_DB_PASSWORD" -v n8n="$N8N_DB_PASSWORD" <<'SQL'
create role takeed_flow login password :'flow';
create role takeed_hub login password :'hub';
create role n8n login password :'n8n';
create database n8n owner n8n;
revoke all on schema takeed from public;
revoke execute on all functions in schema takeed from public;
grant usage on schema takeed to takeed_flow, takeed_hub;
grant execute on function
  takeed.queue_due(), takeed.take_event(), takeed.finish_event(bigint, text), takeed.start_order(jsonb), takeed.start_message(jsonb),
  takeed.start_action(jsonb), takeed.apply_decision(jsonb), takeed.queue_message(jsonb), takeed.message_sent(bigint, text),
  takeed.message_status(jsonb), takeed.record_error(jsonb) to takeed_flow;
grant select on all tables in schema takeed to takeed_hub;
grant insert, update on takeed.settings to takeed_hub;
grant execute on function takeed.add_event(text, text, text, jsonb), takeed.queue_due(), takeed.forget_old_customers(int) to takeed_hub;
grant update (status, attempts, available_at) on takeed.inbox to takeed_hub;
SQL
